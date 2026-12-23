#!/usr/bin/env python3
"""Build the DC20 0.11 equipment list from the Core Rules Beta 0.11 PDF.

    python3 scripts/build-equipment-0.11.py <DC20_Core_Rules_Beta_0_11.pdf> src/engine/rulesets/dc20-0.11/equipment.json

Weapons are read from the Melee and Ranged Weapon tables (p. 170-171) by
column position. Armor (p. 165), Shields (p. 166) and Spell Focuses (p. 167)
are short tables whose layout doesn't survive text extraction, so they are
typed in below (checked by hand against the PDF).
"""
import json
import re
import sys

import pdfplumber

PDF, OUT = sys.argv[1], sys.argv[2]
pdf = pdfplumber.open(PDF)

# p. 165: Armor Table. Light Armor needs Light Armor Training; Heavy Armor
# gives DisADV on Agility Saves ("Rigid").
ARMOR = [
    {"n": "Light Armor (Defensive)", "heavy": False, "pd": 1, "ad": 1},
    {"n": "Light Armor (Deflecting)", "heavy": False, "pd": 2, "ad": 0},
    {"n": "Light Armor (Fortified)", "heavy": False, "pd": 0, "ad": 2},
    {"n": "Light Armor (Insulated)", "heavy": False, "pd": 0, "ad": 0, "res": "Limited Elemental Resistance"},
    {"n": "Heavy Armor (Defensive, Deflecting)", "heavy": True, "pd": 2, "ad": 1},
    {"n": "Heavy Armor (Defensive, Fortified)", "heavy": True, "pd": 1, "ad": 2},
    {"n": "Heavy Armor (Defensive, Insulated)", "heavy": True, "pd": 1, "ad": 0, "res": "Limited Elemental Resistance"},
    {"n": "Heavy Armor (Fortified, Insulated)", "heavy": True, "pd": 0, "ad": 1, "res": "Limited Elemental Resistance"},
    {"n": "Heavy Armor (Tempered)", "heavy": True, "pd": 0, "ad": 0, "res": "Limited Physical Resistance"},
]
# p. 166: Shield Table.
SHIELDS = [
    {"n": "Heater Shield", "pd": 1, "ad": 1},
    {"n": "Buckler", "pd": 2, "ad": 0},
    {"n": "Tower Shield", "pd": 0, "ad": 2},
    {"n": "Crescent Shield", "pd": 1, "ad": 0, "props": "Grasp"},
    {"n": "Round Shield", "pd": 0, "ad": 1, "props": "Toss"},
    {"n": "Kite Shield", "pd": 0, "ad": 1, "props": "Mounted"},
]
# p. 167: Spell Focus Table.
FOCUSES = [
    ("Ceremonial Dagger", "Close Quarters"), ("Doll", "Silent"), ("Holy Medallion", "Amplify"), ("Relic", "Amplify"),
    ("Orb", "Channeling"), ("Ritual Bell", "Reactive"), ("Rod", "Reach"), ("Totem", "Protective"),
    ("Tuning Fork", "Long-Ranged"), ("Wand", "Vicious"),
    ("Censer", "Two-Handed, Amplify x2"), ("Grimoire", "Two-Handed, Vicious x2"), ("Inscribed Tablet", "Two-Handed, Amplify, Protective"),
    ("Mage Staff", "Two-Handed, Powerful, Provoking"), ("Twin Crystals", "Two-Handed, Powerful, Provoking"),
    ("Magical Instrument", "Two-Handed, Long-Ranged, Reactive"), ("Runed Gloves", "Two-Handed, Close Quarters, Reach"),
    ("Tarot Deck", "Two-Handed, Channeling x2"),
]

DMG = {"S": "slashing", "P": "piercing", "B": "bludgeoning"}


def weapons(pn, ranged):
    p = pdf.pages[pn - 1]
    words = p.extract_words(x_tolerance=1.5)
    head = next(w for w in words if w["text"] == "Damage")
    xs = {w["text"]: w["x0"] for w in words if abs(w["top"] - head["top"]) < 3}
    cols = [("style", 0), ("type", xs["Type"] - 5), ("damage", xs["Damage"] - 2), ("props", xs["Properties"] - 2), ("range", xs["Range"] - 2)]
    rows = {}
    for w in words:
        if w["top"] <= head["top"] + 3 or w["top"] > p.height - 50:
            continue
        rows.setdefault(round(w["top"] / 2), []).append(w)
    out, group, last = [], None, None
    for k in sorted(rows):
        r = sorted(rows[k], key=lambda w: w["x0"])
        line = " ".join(w["text"] for w in r)
        if line in ("One-Handed", "Versatile", "Two-Handed"):
            group = line
            continue
        cells = {c: [] for c, _ in cols}
        for w in r:
            col = [c for c, x in cols if w["x0"] >= x][-1]
            cells[col].append(w["text"])
        cells = {c: " ".join(v) for c, v in cells.items()}
        if last and not re.match(r"^\d", cells["damage"]):
            if cells["damage"]:  # a wrapped property that starts left of its column
                cells["props"] = (cells["damage"] + " " + cells["props"]).strip()
            # a wrapped line: the rest of the names or properties
            if cells["type"]:
                last["type"] = (last["type"] + " " + cells["type"]).strip()
            if cells["props"]:
                last["props"] = (last["props"] + " " + cells["props"]).strip().rstrip(",")
            continue
        last = {**cells, "group": group}
        out.append(last)
    items = []
    for row in out:
        m = re.match(r"^(\d+(?: \(\d+\))?) ([SPB](?:/[SPB])*)$", row["damage"])
        if not m:
            raise SystemExit(f"p. {pn}: can't read damage {row['damage']!r} in {row}")
        kinds = "/".join(DMG[x] for x in m.group(2).split("/"))
        for name in [x.strip() for x in row["type"].split(",") if x.strip()]:
            items.append({"n": name, "style": row["style"], "hands": row["group"], "ranged": ranged,
                          "damage": f"{m.group(1)} {kinds}", "props": row["props"].rstrip(","), "range": row["range"], "p": pn})
    return items


out = {
    "source": "DC20 Core Rules Beta 0.11",
    "weapons": weapons(170, False) + weapons(171, True),
    "armor": [{**a, "p": 165} for a in ARMOR],
    "shields": [{**s, "p": 166} for s in SHIELDS],
    "focuses": [{"n": n, "props": pr, "p": 167} for n, pr in FOCUSES],
}
json.dump(out, open(OUT, "w"), indent=0, ensure_ascii=False)
print(f"{len(out['weapons'])} weapons, {len(out['armor'])} armor, {len(out['shields'])} shields, {len(out['focuses'])} focuses")
