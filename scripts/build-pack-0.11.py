#!/usr/bin/env python3
"""Build the DC20 0.11 creator index from the Core Rules Beta 0.11 PDF.

    python3 scripts/build-pack-0.11.py <DC20_Core_Rules_Beta_0_11.pdf> src/engine/rulesets/dc20-0.11/pack.json [rules-text.json]

With a third argument it also writes the full text of every item, as simple
HTML keyed by item id. That file is rulebook text: keep it private (the
app loads it from the GM's browser), never commit it.

Needs pdfplumber. Writes only names, ids, numbers and page numbers: no rules
text leaves the PDF. Numeric effects (HP, PD, Speed, points, ...) are read
from fixed phrases in a feature's text ("Your HP maximum increases by 1") so
that they can be shown and checked in the sheet's breakdowns.
"""
import json
import re
import sys

import pdfplumber

PDF, OUT = sys.argv[1], sys.argv[2]
TEXT_OUT = sys.argv[3] if len(sys.argv) > 3 else None
pdf = pdfplumber.open(PDF)

# ---------------------------------------------------------------- page stream

def kind(w):
    f, s = w["fontname"], w["size"]
    if "Griffon" in f and "Light" not in f:
        return "H%d" % (3 if s < 15 and "Semibold" not in f else (2 if s < 20 else 1))
    if "Griffon-Light" in f:
        return "SUB"
    if "Sans" in f:
        return "TIP"
    if "Bold" in f:
        return "B"
    if "Italic" in f:
        return "I"
    return "T"

SMALL = {"of", "the", "and", "a", "an", "to", "in", "on", "for", "or", "from", "with", "by"}

def title(t):
    out = []
    for i, w in enumerate(t.lower().split()):
        if i and w in SMALL:
            out.append(w)
        elif w.startswith("("):
            out.append("(" + w[1:2].upper() + w[2:])
        else:
            out.append(w[:1].upper() + w[1:])
    return " ".join(out)

def stream(pn):
    """(kind, text, page) lines of one page, left column then right column."""
    p = pdf.pages[pn - 1]
    out = []
    for x0, x1 in ((0, p.width / 2), (p.width / 2, p.width)):
        c = p.crop((x0, 0, x1, p.height - 40))
        words = c.extract_words(extra_attrs=["fontname", "size"], x_tolerance=1.5)
        lines = []
        for w in sorted(words, key=lambda w: (round(w["top"]), w["x0"])):
            hd = kind(w).startswith("H")
            for L in lines[::-1][:3]:
                if abs(L["top"] - w["top"]) < (6 if hd else 2.5) and L["h"] == hd:
                    L["w"].append(w)
                    break
            else:
                lines.append({"top": w["top"], "h": hd, "w": [w]})
        lines.sort(key=lambda L: L["top"])
        for L in lines:
            ws = sorted(L["w"], key=lambda w: w["x0"])
            txt, prev = "", None
            for w in ws:
                if prev is not None and w["x0"] - prev["x1"] > 1.2:
                    txt += " "
                txt += w["text"]
                prev = w
            k = min((kind(w) for w in ws), key=lambda k: int(k[1])) if L["h"] else kind(ws[0])
            if L["h"]:
                txt = title(txt)
            if out and L["h"] and out[-1][0] == k and (out[-1][1].count("(") > out[-1][1].count(")") or out[-1][1].endswith(("of", "-")) or txt.startswith("(")):
                out[-1] = (k, out[-1][1] + " " + txt, pn)  # heading wrapped onto two lines
                continue
            out.append((k, txt, pn))
    return out

def pages(a, b):
    out = []
    for pn in range(a, b + 1):
        out += stream(pn)
    return out

def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower().replace("’", "")).strip("-")

# ---------------------------------------------------------------- effects

NUM = r"(\d+)"
START = r"(?:^|(?<=[.:•] )|(?<=^• ))"
RULES = [
    (START + r"Your HP maximum increases by " + NUM, ["hp.max"], 1),
    (START + r"Your HP maximum decreases by " + NUM, ["hp.max"], -1),
    (START + r"Your SP maximum increases by " + NUM, ["sp.max"], 1),
    (START + r"Your MP maximum increases by " + NUM, ["mp.max"], 1),
    (START + r"You gain " + NUM + r" maximum Stamina Points?", ["sp.max"], 1),
    (START + r"You gain " + NUM + r" maximum Mana Points", ["mp.max"], 1),
    (START + r"You gain " + NUM + r" maximum Health Points?", ["hp.max"], 1),
    (START + r"Your PD increases by " + NUM, ["pd"], 1),
    (START + r"Your AD increases by " + NUM, ["ad"], 1),
    (START + r"Your PD decreases by " + NUM, ["pd"], -1),
    (START + r"Your AD decreases by " + NUM, ["ad"], -1),
    (START + r"Your AD and PD both decrease by " + NUM, ["ad", "pd"], -1),
    (START + r"Your PD and AD both increase by " + NUM, ["ad", "pd"], 1),
    (START + r"Your PD and AD both decrease by " + NUM, ["ad", "pd"], -1),  # Orc, p. 212
    (START + r"Your AD and PD both increase by " + NUM, ["ad", "pd"], 1),
    (START + r"Your Speed and Starting Movement both increase by " + NUM, ["speed", "startingMovement"], 1),
    (START + r"Your Speed increases by " + NUM, ["speed"], 1),
    (START + r"Your Speed decreases by " + NUM, ["speed"], -1),
    (START + r"You gain \+" + NUM + r" Speed and Jump Distance", ["speed", "jump"], 1),
    (START + r"Your Jump Distance increases by " + NUM, ["jump"], 1),
    (START + r"You gain " + NUM + r" Skill Points?", ["points.skill"], 1),
    (START + r"You gain " + NUM + r" Trade Points?", ["points.trade"], 1),
    (START + r"You gain " + NUM + r" Attribute Points?", ["points.attr"], 1),
    (START + r"You decrease your (Might|Agility|Intelligence|Charisma) by " + NUM, None, -1),
]
# "You learn ..." grants of spells and maneuvers, and what they're limited to.
LEARN = re.compile(r"(?:^|(?<=[.:•] ))[Yy]ou learn (\d+|a|an|one) (?:additional )?(?:of the following )?"
                   r"(?:(Attack|Defense|Defensive|Grapple|Utility|Arcane) )?(Spells?|Maneuvers?)\b([^.]*)")
WORDNUM = {"a": 1, "an": 1, "one": 1}

def grant(m):
    n = int(WORDNUM.get(m.group(1), m.group(1)))
    kind = "spells" if m.group(3).startswith("Spell") else "maneuvers"
    rest = m.group(4)
    f = {}
    typ = m.group(2)
    if typ == "Arcane":
        f["sources"] = ["Arcane"]
        if "chosen School" in rest:
            f["note"] = "your chosen School"
    elif typ:
        f["types"] = ["Defense" if typ == "Defensive" else typ]
    names = re.search(r"^(?: of your choice)?: (.*)", rest)
    if names:
        f["names"] = [x.strip() for x in re.split(r",\s*(?:and|or)?\s*|\s+(?:and|or)\s+", names.group(1)) if x.strip()]
    src = re.search(r"from the (Arcane|Divine|Primal) Source", rest)
    if src:
        f["sources"] = [src.group(1)]
    tags = re.search(r"with the ((?:[A-Z][a-z]+,? (?:or )?)+)(?:Spell )?Tags?\b", rest)
    if tags:
        f["tags"] = [x for x in re.split(r",\s*|\s+or\s+|\s+", tags.group(1).strip()) if x and x not in ("or", "Spell")]
    elif re.search(r"Tag", rest):
        f["note"] = re.sub(r"^\s*(of your choice\s*)?", "", rest).strip()[:60]
    if "from your Spell List" in rest or (kind == "spells" and not rest.strip() and n and "from" not in rest):
        f.setdefault("list", True)
    if re.search(r"from any (Spell )?(Source|List)", rest):
        f.pop("list", None)
    elif not f and re.search(r"\b(from|with)\b", rest):
        f["note"] = rest.strip()[:60]
    return [kind, n, f] if f else [kind, n]

ATTR = {"Might": "attr.mig", "Agility": "attr.agi", "Intelligence": "attr.int", "Charisma": "attr.cha"}

def effects(text):
    out = []
    # "§" marks a small heading. When the text before the first one offers a
    # choice, what follows are options to pick from: their numbers don't apply.
    head, *rest = text.split("§")
    if rest and re.search(r"choice|[Cc]hoose|from the list below", head):
        text = head
    t = re.sub(r"\s+", " ", text.replace("§", ""))
    m = re.search(r"While you aren[’']t wearing Armor, you gain \+(\d+) (AD|PD)", t)
    if m:
        out.append([m.group(2).lower(), int(m.group(1)), "noArmor"])
    for pat, targets, sign in RULES:
        for m in re.finditer(pat, t, flags=re.M):
            if targets is None:
                out.append([ATTR[m.group(1)], sign * int(m.group(2))])
            else:
                for tg in targets:
                    out.append([tg, sign * int(m.group(1))])
    seen, uniq = set(), []
    for e in out:
        k = tuple(e)
        if k not in seen:
            seen.add(k)
            uniq.append(e)
    return uniq

items = {}

# Checked by hand: numbers stated without one of the phrases above, and
# expert features whose numbers belong to options picked earlier.
EXTRA = {
    "a.human.attribute-increase": [["points.attr", 1]],
    "a.human.attribute-decrease": [["points.attr", -1]],
    "c.bard.expert-bard": [["points.skill", 2]],  # p. 224
    "c.sorcerer.expert-sorcerer": [],  # p. 265: depends on the Sorcerous Origin
    "c.warlock.expert-warlock": [["hp.max", 1]],  # p. 276: Pact Boon options not applied
    "t.berserker.swift-berserker": [["speed", 2]],  # p. 192 "You gain +2 Speed"
    "t.champion.champions-resolve": [[f"save.{a}", 1] for a in ("mig", "agi", "int", "cha")],  # p. 193
    "t.cleric.divine-guidance": [["points.skill", 1]],  # p. 193 "You gain 1 Skill point"
    "t.monk.steel-fist": [["pd", 1]],
    "t.general.grit": [["grit.max", 4]],  # p. 191 "You gain 4 Grit Points"  # "You gain +1 PD"
    "o.pact-boon.pact-armor": [["ad", 1, "armor"]],  # +1 AD while wearing the Pact Armor
    # p. 201: each Paragon feature is a Class Talent or a General Talent.
    "c.rogue.cypher-speech-flavor-feature": [["points.language", 2]],  # Fluent (2 points) in a Mortal Language of your choice
    "sf.paragon.adept": [["known.talents", 1]],
    "sf.paragon.expert": [["known.talents", 1]],
    "sf.paragon.master": [["known.talents", 1]],
}
# Mastery Limit +1 for free (p. 21-23): which Skills ("skill.*" = all) or Trades.
KNOWLEDGE = ["trade.arc", "trade.eng", "trade.his", "trade.nat", "trade.occ", "trade.rel"]
LIMIT_UP = {
    "c.rogue.roguish-finesse": ["skill.*"],  # Skill Expertise
    "o.divine-domain.knowledge": KNOWLEDGE,
    "a.elf.elven-trades": ["trade.arc", "trade.his", "trade.ill"],
    "a.dwarf.dwarven-trades": ["trade.bla", "trade.bre", "trade.mas"],
    "a.halfling.halfling-trades": ["trade.ani", "trade.her", "trade.nat"],
    "a.gnome.gnomish-trades": ["trade.cry", "trade.eng", "trade.tin"],
}

def gated(text):
    head, *rest = text.split("§")
    if rest and re.search(r"choice|[Cc]hoose|from the list below", head):
        text = head
    return re.sub(r"\s+", " ", text.replace("§", ""))

GRANTS = {  # checked by hand
    "c.bard.expert-bard": [["spells", 1]],  # p. 224, from any Spell List
    "c.sorcerer.expert-sorcerer": [],  # p. 265: Awakening Event option only
    "c.warlock.expert-warlock": [],  # p. 276: Pact Boon options only
    "sf.wizard.witch.covens-gift": [["spells", 1, {"tags": ["Curse"]}]],  # Curse Adept
    "a.fiendborn.fiendish-magic": [["spells", 1, {"tags": ["Charmed", "Communication", "Ailment"], "note": "or your Fiendish Origin's tag"}]],  # p. 214
}

def add(id_, name, page, t, text="", **extra):
    it = {"n": name, "p": page, "t": t, **extra}
    e = EXTRA[id_] if id_ in EXTRA else effects(text)
    g = GRANTS[id_] if id_ in GRANTS else [grant(m) for m in LEARN.finditer(gated(text))]
    e = [x for x in e if x[0] not in ("known.spells", "known.maneuvers")] + [[f"known.{x[0]}", x[1]] for x in g]
    if e:
        it["e"] = e
    if any(len(x) > 2 for x in g):
        it["g"] = g
    if t == "trait" and re.search(r"choose this [Tt]rait multiple times", text):
        it["r"] = True
    req = re.search(r"\(Requires:? ([^)]*?)(?: Trait)?\)", text) if t == "trait" else None
    if req:
        it["req"] = req.group(1).strip()
    if id_ == "sf.warlock.eldritch.alien-comprehension-flavor-feature":
        it["fl"] = ["deep-speech"]  # "You become Fluent in Deep Speech"
    if id_ in LIMIT_UP:
        it["ml"] = LIMIT_UP[id_]
    items[id_] = it
    return id_

# ---------------------------------------------------------------- ancestries

ANCESTRIES = [("Human", 209), ("Elf", 209), ("Dwarf", 210), ("Halfling", 211), ("Gnome", 212), ("Orc", 212),
              ("Dragonborn", 213), ("Giantborn", 213), ("Angelborn", 214), ("Fiendborn", 214)]
BEASTS = ["Furborn", "Featherborn", "Finborn", "Scaleborn", "Chitinborn"]
TRAIT = re.compile(r"^\((-?\d+)\) ([^:]+):\s*(.*)")

def traits_of(lines):
    """Split a run of lines into (cost, name, text, page) traits."""
    out, cur = [], None
    for k, t, pn in lines:
        m = TRAIT.match(t) if k == "B" else None
        if m:
            cur = [int(m.group(1)), m.group(2).strip(), m.group(3), pn]
            out.append(cur)
        elif k.startswith("H"):
            cur = None
        elif cur and k in ("T", "B", "I"):
            cur[2] += " " + t
    return out

anc_lines = pages(209, 219)
names = {n.lower(): n for n, _ in ANCESTRIES} | {n.lower(): n for n in BEASTS} | {"general beast traits": "Beastborn"}
sections, cur = {}, None
for k, t, pn in anc_lines:
    key = t.lower()
    if k in ("H1", "H2", "H3") and key in names:
        cur = names[key]
        sections.setdefault(cur, [])
        continue
    if k in ("H1", "H2") and key in ("beastborn", "beast ancestries"):
        cur = None
        continue
    if cur:
        sections[cur].append((k, t, pn))

ancestries = []
general_beast = []
for cost, name, text, pn in traits_of(sections.get("Beastborn", [])):
    general_beast.append({"id": add(f"a.beast.{slug(name)}", name, pn, "trait", text), "cost": cost, "mandatory": False})
for name in [n for n, _ in ANCESTRIES] + BEASTS:
    traits = [] if name not in BEASTS else list(general_beast)
    for cost, tname, text, pn in traits_of(sections.get(name, [])):
        tid = f"a.{slug(name)}.{slug(tname)}"
        while tid in items:
            tid += "-2"
        traits.append({"id": add(tid, tname, pn, "trait", text), "cost": cost, "mandatory": False})
    page = next((p for n, p in ANCESTRIES if n == name), None) or next((pn for k, t, pn in anc_lines if t.lower() == name.lower()), 215)
    ancestries.append({"id": add(f"anc.{slug(name)}", name, page, "ancestry"), "name": name, "points": 0, "traits": traits})

# ---------------------------------------------------------------- classes

CLASSES = [  # name, table page, features first page, subclasses page, last page
    ("Bard", 222, 223, 225, 225), ("Berserker", 226, 227, 229, 230), ("Champion", 231, 232, 233, 234),
    ("Cleric", 235, 236, 239, 239), ("Commander", 240, 241, 243, 243), ("Druid", 244, 245, 248, 248),
    ("Hunter", 249, 250, 252, 254), ("Monk", 255, 256, 258, 258), ("Rogue", 259, 260, 262, 262),
    ("Sorcerer", 263, 264, 266, 266), ("Spellblade", 267, 268, 271, 273), ("Warlock", 274, 275, 278, 279),
    ("Wizard", 280, 281, 283, 284),
]
COLS = {"Health": "hp", "Attribute": "attr", "Skill": "skill", "Trade": "trade", "Stamina": "sp",
        "Maneuvers": "maneuvers", "Mana": "mp", "Spells": "spells"}

def class_table(pn):
    p = pdf.pages[pn - 1]
    ws = p.extract_words()
    char = next(w for w in ws if w["text"] == "Char")
    hdr = [w for w in ws if abs(w["top"] - char["top"]) < 2 and w["text"] in COLS]
    feat = next(w for w in ws if abs(w["top"] - char["top"]) < 2 and w["text"] == "Features")
    cols = sorted(hdr, key=lambda w: w["x0"])
    out = {v: [0] * 10 for v in COLS.values()}
    rows = [w for w in ws if w["top"] > char["top"] + 15 and w["x0"] < cols[0]["x0"] - 5 and re.fullmatch(r"\d+", w["text"])]
    seen = set()
    for r in rows:
        lvl = int(r["text"])
        if not 1 <= lvl <= 10 or lvl in seen:
            continue
        seen.add(lvl)
        cells = [w for w in ws if abs(w["top"] - r["top"]) < 3 and cols[0]["x0"] - 8 <= w["x0"] < feat["x0"] - 4]
        for w in cells:
            m = re.match(r"^\+?(\d+)", w["text"])
            if not m:
                continue
            col = min(cols, key=lambda c: abs(c["x0"] - w["x0"]) if c["x0"] - 12 <= w["x0"] else 999)
            key = COLS[col["text"]]
            if out[key][lvl - 1] == 0:
                out[key][lvl - 1] = int(m.group(1))
    if len(seen) != 10:
        raise SystemExit(f"class table on p. {pn}: found levels {sorted(seen)}")
    return out, [COLS[c["text"]] for c in cols]

# Features whose numbers depend on options the player picks (the sheet can't
# know which), so none of their numbers are applied automatically.
CHOICES = {"c.spellblade.spellblade-disciplines", "t.sorcerer.sorcerous-origin-expansion"}
GENERIC = {"talent", "path progression", "subclass", "ancestry points", "level 7 subclass expert feature",
           "subclass expert feature", "level 10 subclass master feature"}
LEVEL = re.compile(r"^Level (\d+)\b", re.I)
SUBLEVEL = re.compile(r"\(Level (\d+)\)\s*$", re.I)

def heading_items(lines):
    """H3 headings with the text below them, until the next heading."""
    out, cur = [], None
    for k, t, pn in lines:
        if k == "H3":
            cur = [t, "", pn]
            out.append(cur)
        elif k.startswith("H"):
            cur = None
        elif cur and k in ("T", "B", "I"):
            cur[1] += t + "\n"
    return out

classes = []
for name, tpage, fpage, spage, last in CLASSES:
    scaling, colkeys = class_table(tpage)
    key = slug(name)
    martial = "maneuvers" in colkeys
    caster = "spells" in colkeys
    lines = pages(fpage, spage)
    # Class features by level, up to the Subclasses heading.
    feats, level = {}, None
    sub_at = next((i for i, (k, t, pn) in enumerate(lines) if k in ("H1", "H2") and t.lower() == "subclasses" and pn >= spage - 1), len(lines))
    for k, t, pn in lines[:sub_at]:
        if k == "H2" and LEVEL.match(t):
            level = int(LEVEL.match(t).group(1))
        elif level and k == "H3":
            feats.setdefault(level, []).append([t, "", pn])
        elif level in (5, 9) and not feats.get(level) and k in ("T", "B"):
            # p. 270: the Spellblade's Level 9 feature has no name heading
            feats[level] = [[f"{'Expert' if level == 5 else 'Master'} {name}", t + "\n", pn]]
        elif level and feats.get(level) and k in ("T", "B", "I", "SUB"):
            feats[level][-1][1] += ("§" if k == "SUB" else t) + "\n"
    # Subclasses: H2 names, H3 features "(Level N)".
    sublines = lines[sub_at:] + (pages(spage + 1, last) if last > spage else [])
    subclasses, cur = [], None
    for k, t, pn in sublines:
        if k in ("H1", "H2") and t.lower() not in ("subclasses",) and not LEVEL.match(t):
            cur = {"id": add(f"sub.{key}.{slug(t)}", t, pn, "subclass", src=key), "name": t, "features": {}}
            subclasses.append(cur)
        elif cur and k == "H3":
            m = SUBLEVEL.search(t)
            lvl = int(m.group(1)) if m else (max(cur["features"]) if cur["features"] else 3)
            fname = SUBLEVEL.sub("", t).strip()
            cur["features"].setdefault(lvl, []).append([fname, "", pn])
        elif cur and cur["features"] and k in ("T", "B", "I", "SUB"):
            lst = cur["features"][max(cur["features"])]
            lst[-1][1] += ("§" if k == "SUB" else t) + "\n"
    levels = []
    for lvl in range(1, 11):
        granted = []
        for fname, text, pn in feats.get(lvl, []):
            if fname.lower() in GENERIC:
                continue
            fid = f"c.{key}.{slug(fname)}"
            while fid in items:
                fid += "-2"
            granted.append(add(fid, fname, pn, "class", "" if fid in CHOICES else text, src=key))
        if granted:
            levels.append({"level": lvl, "name": "Class Features", "choose": 0, "talent": False, "items": granted})
        if lvl == 3:
            levels.append({"level": 3, "name": "Subclass", "choose": 1, "talent": False, "items": [s["id"] for s in subclasses] + ["sub.paragon"]})
        if lvl in (2, 4, 6, 8):
            levels.append({"level": lvl, "name": "Path Progression", "choose": 1, "talent": False,
                           "items": [f"path.martial.{lvl}", f"path.spellcaster.{lvl}"]})
    subs = []
    for s in subclasses:
        fl = []
        for lvl, lst in sorted(s["features"].items()):
            ids = []
            for fname, text, pn in lst:
                fid = f"sf.{key}.{slug(s['name'])}.{slug(fname)}"
                while fid in items:
                    fid += "-2"
                ids.append(add(fid, fname, pn, "subclass-feature", text, src=key))
            fl.append({"level": lvl, "items": ids})
        subs.append({"id": s["id"], "features": fl})
    classes.append({"id": add(f"class.{key}", name, tpage, "class-entry"), "name": name, "key": key,
                    "martial": martial, "spellcaster": caster, "scaling": scaling, "levels": levels, "subclasses": subs})

# Class Spell Lists (Spellcasting Path boxes, checked by hand). Martial classes
# have none until they take the Spellcaster Path (p. 201: then they choose a
# class's Spell List).
SPELL_LISTS = {
    "bard": {"schools": ["Enchantment"], "tags": ["Embolden", "Enfeeble", "Healing", "Illusion", "Sound"]},  # p. 222
    "cleric": {"sources": ["Divine"]},  # p. 235
    "druid": {"sources": ["Primal"]},  # p. 244
    "sorcerer": {"choose": {"kind": "sources", "n": 1}},  # p. 263
    "spellblade": {"tags": ["Weapon", "Ward"], "choose": {"kind": "schools", "n": 2}},  # p. 268
    "warlock": {"choose": {"kind": "schools", "n": 3}},  # p. 274
    "wizard": {"sources": ["Arcane"]},  # p. 280
}
for c in classes:
    if c["key"] in SPELL_LISTS:
        c["spellList"] = SPELL_LISTS[c["key"]]

# Paragon subclass (p. 201) and Character Paths (p. 201).
add("sub.paragon", "Paragon", 201, "subclass")
for lvl in (2, 4, 6, 8):
    add(f"path.martial.{lvl}", "Martial Path", 201, "path",
        "Stamina Points: You gain 1 maximum Stamina Point.\nManeuvers: You learn 1 Maneuver.\nHealth Points: You gain 1 maximum Health Point.")
    add(f"path.spellcaster.{lvl}", "Spellcaster Path", 201, "path",
        "Mana Points: You gain 3 maximum Mana Points.\nSpells Known: You learn 1 Spell.")
paragon = {"id": "sub.paragon", "features": [
    {"level": 3, "items": [add("sf.paragon.adept", "Adept Paragon", 201, "subclass-feature"),
                           add("sf.paragon.jack", "Jack of One Trade", 201, "subclass-feature", "You gain 1 Trade Point.")]},
    {"level": 7, "items": [add("sf.paragon.expert", "Expert Paragon", 201, "subclass-feature")]},
    {"level": 10, "items": [add("sf.paragon.master", "Master Paragon", 201, "subclass-feature")]},
]}
for c in classes:
    c["subclasses"].append(paragon)

# ---------------------------------------------------------------- talents

talents = []
tl = pages(191, 200)
group = None
for k, t, pn in tl:
    low = t.lower()
    if k in ("H1", "H2"):
        if low == "general talents":
            group = "general"
        elif low in (c[0].lower() for c in CLASSES):
            group = slug(t)
        elif low in ("talents", "class talents", "talent requirements"):
            continue
        continue
    if k == "H3" and group:
        tid = f"t.{group}.{slug(t)}"
        talents.append([tid, t, "", pn, group])
    elif talents and k in ("T", "B"):  # italic lines are requirements
        talents[-1][2] += t + "\n"
for tid, name, text, pn, group in talents:
    add(tid, name, pn, "talent", "" if tid in CHOICES else text, **({} if group == "general" else {"src": group}))

def fields(lines):
    """Cost and Range lines (short numbers-and-units values) of a spell or maneuver."""
    out = {}
    for _, t, _ in lines:
        m = re.match(r"^(?:•\s*)?(Cost|Range):\s*(.{1,40})$", t)
        if m and m.group(1).lower() not in out:
            out[m.group(1).lower()] = m.group(2).strip()
    return out

# ---------------------------------------------------------------- maneuvers

maneuvers, mtype = [], None
ml = pages(52, 60)
for i, (k, t, pn) in enumerate(ml):
    if k == "H2" and t.endswith("Maneuvers"):
        mtype = t.replace(" Maneuvers", "")
    elif k == "H3" and mtype:
        nxt = [x[1] for x in ml[i + 1:i + 6]]
        if any(x.startswith("• Cost") or x.startswith("Cost:") or "Martial Enhancements" in x for x in nxt):
            maneuvers.append(add(f"m.{slug(t)}", t, pn, "maneuver", school=mtype, **fields(ml[i + 1:i + 8])))

# ---------------------------------------------------------------- spells

spells = []
sl = pages(70, 160)
for i, (k, t, pn) in enumerate(sl):
    if k == "H3" and i + 1 < len(sl) and sl[i + 1][1].startswith(("Source:", "Spell List:")):
        src = sl[i + 1][1].split(":", 1)[1].strip()
        school = next((x[1].split(":", 1)[1].strip() for x in sl[i + 1:i + 4] if x[1].startswith(("School:", "Spell School:"))), "")
        tags = ""
        for j in range(i + 1, i + 8):
            if sl[j][1].startswith(("Tags:", "Spell Tags:")):  # p. 114: Lightning Rod says "Spell Tags"
                tags = sl[j][1].split(":", 1)[1]
                for x in sl[j + 1:j + 3]:
                    if x[1].startswith("Cost:") or ":" in x[1]:
                        break
                    tags += " " + x[1]
                break
        sid = f"s.{slug(t)}"
        if not school and t.startswith("Summon "):
            school = "Conjuration"  # p. 68-69: Summon spells are listed under Conjuration
        # The book writes "Emotion" (Command) and "Plant" (Nature's Tether) once each; its tag list (p. 64-66) says Emotions and Plants.
        tags = re.sub(r"\bEmotion\b", "Emotions", re.sub(r"\bPlant\b", "Plants", tags))
        if sid not in items:
            spells.append(add(sid, t, pn, "spell", school=school, sources=src, **fields(sl[i + 1:i + 10]),
                              tags=[x.strip() for x in tags.split(",") if x.strip()]))

# ---------------------------------------------------------------- full text (private)

def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def to_html(lines):
    """Stream lines of one item -> simple HTML."""
    out, para, kind, para_src = [], [], None, []
    def flush():
        nonlocal para, kind
        if para:
            txt = " ".join(para).replace("- ", "-") if False else " ".join(para)
            tag = {"li": "li", "tip": "p class=\"tip\"", "p": "p"}[kind]
            out.append(f"<{tag}>{txt}</{tag.split()[0]}>")
        para, kind = [], None
    FIELD = re.compile(r"^(•\s*)?(Cost|Range|Duration|Targets?|Area|Requirements?|Source|School|Tags|Spell List):")
    for k, t in lines:
        if kind and para and FIELD.match(para_src[-1] if para_src else "") and not para_src[-1].rstrip().endswith(","):
            flush()  # one-line fields (Cost, Range, ...) end their paragraph
        para_src.append(t)
        if k == "SUB" or k == "H3":
            flush()
            out.append(f"<h4>{esc(t)}</h4>")
            continue
        if k == "TIP":
            if kind != "tip" or t.startswith(("DC Tip", "Example", "Beta Note")):
                flush()
                kind = "tip"
            para.append(esc(t))
            continue
        lead = re.match(r"^(•\s*)?(\(-?\d+\)\s*)?([A-Z][^:.]{0,40}:)(.*)$", t)
        if t.startswith("•"):
            flush()
            kind = "li"
            t2 = t[1:].strip()
            m = re.match(r"^([A-Z][^:.]{0,40}:)(.*)$", t2)
            para.append(f"<b>{esc(m.group(1))}</b>{esc(m.group(2))}" if m and k == "B" else esc(t2))
        elif k == "B" and lead:
            flush()
            kind = "p"
            para.append(f"<b>{esc((lead.group(2) or '') + lead.group(3))}</b>{esc(lead.group(4))}")
        elif k == "I":
            flush()
            kind = "p"
            para.append(f"<i>{esc(t)}</i>")
        else:
            if kind is None or kind == "tip":
                flush()
                kind = "p"
            para.append(esc(t))
    flush()
    html = "".join(out).replace("</li><li>", "</li><li>")
    html = re.sub(r"((?:<li>.*?</li>)+)", r"<ul>\1</ul>", html)
    return html

def block(name, page, until):
    """Lines after the heading `name` on `page` (or the next page) until `until(kind, text)`."""
    for pn in (page, page - 1):
        lines = stream(pn) + stream(pn + 1) if pn > 0 else []
        for i, (k, t, _) in enumerate(lines):
            hit = (k.startswith("H") and SUBLEVEL.sub("", t).strip().lower() == name.lower()) or \
                  (k == "B" and re.match(r"^\(-?\d+\) " + re.escape(name) + ":", t))
            if not hit:
                continue
            body = []
            if k == "B":
                body.append((k, t))
            for k2, t2, _ in lines[i + 1:]:
                if until(k2, t2):
                    break
                body.append((k2, t2))
            return body
    return None

_cache = {}
_stream = stream
def stream(pn):  # noqa: F811 - memoized for the options and text passes
    if pn not in _cache:
        _cache[pn] = _stream(pn)
    return _cache[pn]

HEADINGS = lambda k, x: k in ("H1", "H2", "H3")

# ---------------------------------------------------------------- options inside features

# Options a feature asks you to pick (Monk Stances, Divine Domains, ...), from
# the hand-checked table in dc20_options.py. Each option becomes an item of
# its own (t "option", `of` its feature) with its own numbers; the feature
# gets `o` (how many, which) and talents that add picks get `ox`.
import html as _html
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dc20_options import OPTIONS, OPTION_EFFECTS, option_id, split  # noqa: E402

# Benefits that only apply while in the stance / after drinking the concoction.
NO_EFFECTS = {"c.monk.monk-stance", "sf.hunter.monster-slayer.monstrous-concoctions"}
SPELL_SCHOOLS = sorted({items[s].get("school") for s in spells if items[s].get("school")})
option_text = {}
for fid, spec in OPTIONS.items():
    it = items[fid]
    more = spec.get("more")
    if isinstance(more, list):
        it["ox"] = more
    if "style" not in spec:
        continue
    if spec.get("names") == "SCHOOLS":
        spec = {**spec, "names": SPELL_SCHOOLS}
    b = block(it["n"], it["p"], HEADINGS)
    opts = split(to_html(b) if b else "", spec)
    if not opts:
        raise SystemExit(f"no options found for {fid}")
    ids = []
    for i, (name, body) in enumerate(opts):
        name = _html.unescape(spec["labels"][i] if spec.get("labels") else name)
        if spec["style"] == "b":  # the name is shown already
            body = re.sub(r"^<p><b>[^<]{1,40}:</b>\s*", "<p>", body)
        oid = option_id(fid, name)
        if oid in items:
            raise SystemExit(f"duplicate option id {oid}")
        text = re.sub(r"\s+", " ", _html.unescape(re.sub(r"<[^>]+>", " ", body))).strip()
        if name in OPTION_EFFECTS:
            EXTRA[oid] = OPTION_EFFECTS[name]
        elif fid in NO_EFFECTS:
            EXTRA[oid] = []
            GRANTS[oid] = []
        add(oid, name, it["p"], "option", text, of=fid)
        if isinstance(more, dict) and i in more:
            items[oid]["ox"] = more[i]
        lv = re.search(r"\(Requires Level (\d+)\)", text)
        if lv:
            items[oid]["lv"] = int(lv.group(1))
        rp = spec.get("repeat")
        if rp is True or (isinstance(rp, list) and i in rp):
            items[oid]["r"] = True
        if body:
            option_text[oid] = body
        ids.append(oid)
    it["o"] = {"n": spec["n"], "label": spec["label"], "items": ids, **({"plain": True} if spec["style"] == "names" else {})}
# Starting Equipment of each class (on its class table page); the text goes in the text file.
for name, tpage, fpage, *_ in CLASSES:
    for pn in range(tpage, fpage + 1):
        if any(k == "H2" and t == "Starting Equipment" for k, t, _ in stream(pn)):
            sid = f"start.{slug(name)}"
            items[sid] = {"n": f"{name} starting equipment", "p": pn, "t": "start"}
            b = block("Starting Equipment", pn, HEADINGS)
            if b:  # class table cells that spill into the block show up as tips
                option_text[sid] = re.sub(r'<p class="tip">[^<]*(?:Points Known|Features)[^<]*</p>', "", to_html(b))
            for c in classes:
                if c["name"] == name:
                    c["start"] = sid
            break
    else:
        raise SystemExit(f"no Starting Equipment for {name}")

# Actions in combat (p. 42-49), for the Combat tab's quick reference.
ACTIONS = [
    ("Your turn", [("Action Points", 42), ("Minor Action", 44)]),
    ("Offensive", [("Attack", 44), ("Disarm", 44), ("Grapple", 44), ("Shove", 45)]),
    ("Defensive", [("Disengage", 45), ("Dodge", 45), ("Sneak", 45)]),
    ("Utility", [("Move", 45), ("Help", 45), ("Spell", 45), ("Maneuver", 45), ("Sustain Action", 45)]),
    ("Skill based", [("Analyze Creature", 46), ("Combat Insight", 46), ("Conceal Object", 46), ("Intimidate", 46), ("Investigate", 46), ("Extend Jump", 46), ("Search", 47), ("Taunt", 47)]),
    ("Reactions", [("Opportunity Attack", 48), ("Combo Action", 48), ("Spell Duel", 49)]),
]
actions = []
for group, lst in ACTIONS:
    ids = []
    for name, pn in lst:
        aid = f"act.{slug(name)}"
        items[aid] = {"n": name, "p": pn, "t": "action"}
        b = block(name, pn, lambda k, x: k in ("H1", "H2", "H3"))
        if not b:
            raise SystemExit(f"no text for action {name} p. {pn}")
        option_text[aid] = to_html(b)
        ids.append(aid)
    actions.append({"group": group, "items": ids})

# Class introductions (the text above each class table).
for name, tpage, *_ in CLASSES:
    intro = []
    for k, t, _ in stream(tpage):
        if k == "SUB":
            break
        if k in ("T", "B", "I"):
            intro.append((k, t))
    if intro:
        option_text[f"class.{slug(name)}"] = to_html(intro)

# Talents you can take more than once (their text says so: "multiple times",
# "twice", or "a second time" from Level 15), and the level they require.
for tid in [t[0] for t in talents]:
    b = block(items[tid]["n"], items[tid]["p"], HEADINGS)
    words = " ".join(x[1] for x in b) if b else ""
    if re.search(r"take this Talent (multiple times|twice|a second time)", words):
        items[tid]["r"] = True
    lv = re.search(r"Requirements?:[^.]*?\bLevel (\d+)", words)
    if lv:
        items[tid]["lv"] = int(lv.group(1))
# p. 281: School Magic spells come from the School picked as the option.
for g in items["c.wizard.spell-school-initiate"]["g"]:
    g[2].pop("note", None)
    g[2]["optSchools"] = True

# p. 263-264: the Sorcerer subclasses have no Flavor Feature yet and may use
# the Paragon one (Jack of One Trade: 1 Trade Point) meanwhile. Optional.
for fid in ("sf.sorcerer.spellweaver.exacting-hand", "sf.sorcerer.chaos.surge-of-chaos"):
    oid = f"o.{fid.split('.')[2]}.jack"
    add(oid, "Jack of One Trade (Paragon Flavor Feature)", 201, "option", "You gain 1 Trade Point.", of=fid)
    option_text[oid] = "<p>You gain 1 Trade Point (the Paragon Subclass Flavor Feature, p. 201).</p>"
    items[fid]["o"] = {"n": 1, "label": "optional Flavor Feature", "items": [oid], "optional": True}

# Spell Attacks' damage on a Hit ("Hit: The target takes 1 Fire damage"), for the roll result.
HIT_DMG = re.compile(r"Hit: The targets? takes? (\d+) ((?:[A-Z][a-z]+(?:, | or |, or ))*[A-Z][a-z]+) [Dd]amage")
for sid in spells:
    b = block(items[sid]["n"], items[sid]["p"], lambda k, x: k in ("H1", "H2", "H3"))
    m = HIT_DMG.search(re.sub(r"\s+", " ", " ".join(x[1] for x in b))) if b else None
    if m and not items[sid]["n"].startswith("Summon "):  # a summon's own attacks, not the spell's
        items[sid]["dmg"] = f"{m.group(1)} {m.group(2).lower()}"

pack = {
    "source": {"book": "DC20 Core Rules Beta 0.11"},
    "classes": classes,
    "ancestries": ancestries,
    "talents": [t[0] for t in talents],
    "maneuvers": maneuvers,
    "techniques": [],
    "actions": actions,
    "spells": spells,
    "items": items,
}
json.dump(pack, open(OUT, "w"), separators=(",", ":"), ensure_ascii=False)
print(f"{len(classes)} classes, {len(ancestries)} ancestries, {len(talents)} talents, {len(maneuvers)} maneuvers, {len(spells)} spells, {len(items)} items")


if TEXT_OUT:
    texts, missing = {}, []
    for id_, it in items.items():
        t = it["t"]
        if t in ("class-entry", "ancestry", "path", "option", "start", "action") or id_.startswith(("sub.paragon", "sf.paragon")):
            continue
        if t == "trait":
            stop = lambda k, x: k.startswith("H") or (k == "B" and re.match(r"^\(-?\d+\) [^:]+:", x))
        elif t == "subclass":
            stop = lambda k, x: k.startswith("H")
        elif t in ("spell", "maneuver"):
            stop = lambda k, x: k in ("H1", "H2", "H3")
        else:
            stop = lambda k, x: k in ("H1", "H2", "H3")
        b = block(it["n"], it["p"], stop)
        if b:
            texts[id_] = to_html(b)
        else:
            missing.append(id_)
    texts.update(option_text)
    json.dump({"book": "DC20 Core Rules Beta 0.11", "text": texts}, open(TEXT_OUT, "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"text for {len(texts)} items; none found for {len(missing)}: {missing[:20]}")
