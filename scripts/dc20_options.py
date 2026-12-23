"""Choices inside class features and talents (DC20 Core Rules Beta 0.11).

Checked by hand against the rulebook: which features ask the player to pick
from a list when they gain the feature (Monk Stances, Divine Domains, ...),
how many, and how the options are laid out in the feature's text. Choices
made each time a feature is used (Bardic Performance, Wild Form traits,
Arcane Sigil enhancements, ...) are not listed.

Each entry:
  n      how many to pick
  style  "h4"   options are small headings
         "b"    options are paragraphs that start with a bold "Name:"
         "li"   options are bullets that start with "Name:"
         "names" a plain list given in `names` (no text of their own)
  after  options start after this text (default: the start)
  until  and end before this text
  labels names for options that have none of their own (by position)
  label  what the player picks ("Monk Stance"); shown in the creator
  repeat options that can be picked more than once: True (all) or positions
  more   for talents and options that raise another feature's count:
         [[feature id, n], ...]
Option text is cut out of the feature's HTML (see build-pack-0.11.py), so
each option has its own text and its own numbers.
"""
import re


OPTIONS = {
    # ---- class features
    "c.bard.magical-maestro": {"n": 1, "style": "li", "after": "Magical Expression", "label": "Magical Expression"},  # p. 222
    "c.cleric.divine-domain": {"n": 2, "style": "h4", "label": "Divine Domain", "repeat": [2]},  # p. 236: Magic can be chosen multiple times
    "c.druid.wild-speech-flavor": {"n": 1, "style": "li", "label": "Wild Speech", "cut": r"\s*WILD SPEECH SIDEBAR.*"},  # p. 246
    "c.hunter.favored-terrain": {"n": 2, "style": "b", "after": "<h4>Terrains</h4>", "label": "Favored Terrain"},  # p. 250
    "c.hunter.bestiary-flavor-feature": {"n": 1, "style": "names", "label": "Starting Entries", "names": [
        "Aberration", "Beast", "Celestial", "Construct", "Dragon", "Elemental", "Fey", "Fiend", "Giant", "Humanoid", "Ooze", "Plant", "Undead"]},  # p. 250
    "c.monk.monk-stance": {"n": 2, "style": "h4", "label": "Monk Stance"},  # p. 256
    "c.sorcerer.innate-power": {"n": 1, "style": "li", "after": "<h4>Sorcerous Origins</h4>", "label": "Sorcerous Origin"},  # p. 264
    "c.sorcerer.expert-sorcerer": {"n": 1, "style": "li", "after": "<h4>Innate Power</h4>", "until": "<h4>Overload Magic</h4>", "label": "Improved Origin"},  # p. 265
    "c.spellblade.spellblade-disciplines": {"n": 2, "style": "b", "label": "Spellblade Discipline"},  # p. 269
    "c.warlock.pact-boon": {"n": 1, "style": "h4", "label": "Pact Boon"},  # p. 275
    "c.warlock.expert-warlock": {"n": 1, "style": "b", "after": "<h4>Pact Boon</h4>", "label": "Improved Pact Boon", "repeat": True},  # p. 276; p. 199: more than once
    "c.wizard.spell-school-initiate": {"n": 1, "style": "names", "label": "Spell School", "names": "SCHOOLS"},  # p. 281
    # ---- subclass features
    "sf.berserker.elemental-fury.raging-elements": {"n": 1, "style": "names", "label": "Elemental Rage damage", "names": [
        "Cold", "Corrosion", "Fire", "Lightning", "Poison", "Physical"]},  # p. 229
    "sf.hunter.monster-slayer.monstrous-concoctions": {"n": 2, "style": "h4", "label": "Concoction"},  # p. 252
    "sf.spellblade.rune-knight.rune-weapon": {"n": 2, "style": "h4", "label": "Rune"},  # p. 272
    "sf.warlock.trickster.aspect-of-the-trickster": {"n": 1, "style": "names", "label": "Trickster Condition", "names": [
        "Charmed", "Intimidated", "Taunted"]},  # p. 279
    # ---- talents
    "t.general.origin-increase": {"n": 2, "style": "li", "label": "Option", "repeat": True},  # p. 191
    "t.cleric.expanded-domain": {"n": 1, "style": "li", "label": "Benefit", "labels": ["1 Divine Domain and +2 MP", "2 Divine Domains"],
                                 "more": {0: [["c.cleric.divine-domain", 1]], 1: [["c.cleric.divine-domain", 2]]}},
    "t.monk.expanded-stances": {"more": [["c.monk.monk-stance", 4]]},
    "t.hunter.expanded-terrains": {"more": [["c.hunter.favored-terrain", 2]]},
    "t.spellblade.expanded-disciplines": {"n": 1, "style": "li", "label": "Benefit", "labels": ["1 Discipline, +1 HP and MP", "2 Disciplines"],
                                          "more": {0: [["c.spellblade.spellblade-disciplines", 1]], 1: [["c.spellblade.spellblade-disciplines", 2]]}},
    "t.sorcerer.sorcerous-origin-expansion": {"n": 2, "style": "li", "label": "Option", "labels": ["+2 MP", "1 more Sorcerous Origin", "Improve an Origin (level 6)"], "repeat": [1, 2],
                                              "more": {1: [["c.sorcerer.innate-power", 1]], 2: [["c.sorcerer.expert-sorcerer", 1]]}},
    "t.warlock.pact-boon-expansion": {"n": 1, "style": "li", "label": "Option", "labels": ["1 more Pact Boon", "Improve 2 Pact Boons (level 6)", "+3 HP, improve 1 Pact Boon (level 6)"],
                                      "more": {0: [["c.warlock.pact-boon", 1]], 1: [["c.warlock.expert-warlock", 2]], 2: [["c.warlock.expert-warlock", 1]]}},
    "t.warlock.pact-curse": {"n": 1, "style": "li", "label": "Pact Curse"},
    "t.wizard.expanded-spell-school": {"more": [["c.wizard.spell-school-initiate", 1]]},
}

# Numbers in an option's text that the fixed phrases don't catch (checked by hand).
OPTION_EFFECTS = {
    "+1 Attribute Point": [["points.attr", 1]],
    "+2 Ancestry Points": [["points.ancestry", 2]],
    "+4 Skills Points": [["points.skill", 4]],  # Origin Increase, p. 191
    "Ancestral": [["points.ancestry", 2]],  # Divine Domain, p. 236
    "Swamp": [["points.trade", 3]],  # Favored Terrain, p. 250
    "Ancestral Bloodline": [["points.ancestry", 2]],  # Sorcerous Origin p. 264, and its Expert benefit p. 265
    "1 Divine Domain and +2 MP": [["mp.max", 2]],  # p. 193
    "1 Discipline, +1 HP and MP": [["hp.max", 1], ["mp.max", 1]],  # p. 198
    "+2 MP": [["mp.max", 2]],  # p. 197
    "+3 HP, improve 1 Pact Boon (level 6)": [["hp.max", 3]],  # p. 199
}


def _name_of(chunk_html):
    t = re.sub(r"<[^>]+>", "", chunk_html).strip()
    m = re.match(r"^(\([^)]*\)\s*)?([^:.]{1,40}?):", t)
    if m:
        return m.group(2).strip()
    return t[:40].rstrip(" .")


def split(html, spec):
    """[(name, option html)] cut out of a feature's HTML."""
    if spec["style"] == "names":
        return [(n, "") for n in spec["names"]]
    s = html
    if spec.get("after"):
        i = s.find(spec["after"])
        if i < 0:
            raise ValueError(f"marker {spec['after']!r} not found")
        s = s[i + len(spec["after"]):]
    if spec.get("until"):
        s = s.split(spec["until"])[0]
    out = []
    if spec["style"] == "h4":
        parts = re.split(r"<h4>(.*?)</h4>", s)
        for i in range(1, len(parts), 2):
            out.append((parts[i], parts[i + 1]))
    elif spec["style"] == "b":
        parts = re.split(r"(?=<p><b>[^<]{1,40}:</b>)", s)
        for p in parts[1:]:
            p = re.split(r"<h4>", p)[0]
            out.append((_name_of(p), p))
    elif spec["style"] == "li":
        m = re.search(r"<ul>(.*?)</ul>", s, flags=re.S)
        if not m:
            raise ValueError("no list found")
        for li in re.findall(r"<li>(.*?)</li>", m.group(1), flags=re.S):
            if spec.get("cut"):
                li = re.sub(spec["cut"], "", li, flags=re.S)
            name = _name_of(li)
            body = li
            mm = re.match(r"^((?:<b>)?[^<:]{1,40}:(?:</b>)?)\s*(.*)$", li, flags=re.S)
            if mm and len(name) < 40 and ":" in li[:45]:
                body = mm.group(2)
                out.append((name, f"<p>{body}</p>"))
            else:
                out.append((name, f"<p>{li}</p>"))
    return out


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def option_id(feature_id, name):
    """Short ids (picks are stored in the room: keep them under 40 characters)."""
    base = feature_id.split(".")[-1]
    base = re.sub(r"-flavor(-feature)?$", "", base)
    oid = f"o.{base[:16].rstrip('-')}.{slug(name)[:18].rstrip('-')}"
    return oid
