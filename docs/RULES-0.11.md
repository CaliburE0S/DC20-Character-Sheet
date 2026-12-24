# DC20 Beta 0.11 ruleset

`src/engine/rulesets/dc20-0.11/` follows the DC20 Core Rules Beta 0.11
rulebook (released 2026-12-22). It started as a preview built from the
pazindorb/dc20rpg `features` branch (MIT) and was then checked line by line
against the rulebook; rulebook page numbers are in code comments. The
rulebook PDF is kept privately by the GM; no rules text is in this repo.

## Status

- Stable (`preview` off). New characters start on `dc20-0.11`
  (`LATEST_RULESET`, `DEFAULT_RULESET`). Saved sheets keep their ruleset;
  a saved sheet with no ruleset recorded is treated as 0.10.5.
- A rules selector at the bottom of each sheet, and the GM's "switch every
  party sheet" button, move sheets between versions.
- Switching (`src/engine/switchRuleset.ts`) never deletes data. Values the
  target rules don't use (Grit, Medicine, Trickery, Save Points) stay in the
  record and return on switching back. Animal mastery is copied to the
  Animal Handling trade if that trade is empty.

## Changes from 0.10.5

| # | Area | 0.10.5 | 0.11 | Rulebook |
|---|------|--------|------|----------|
| 1 | Grit | resource, 2 + CHA | removed (now a Talent) | p. 284 |
| 2 | Save Points | none | 2 + CHA, up to +3 per attribute save | p. 28 |
| 3 | Saves | 4 attribute saves + Physical/Mental | 4 attribute saves only | p. 28 |
| 4 | Max HP | class HP + MIG | class HP + MIG (unchanged; the draft's 2 × MIG was wrong) | p. 35 |
| 5 | Tier | none | 1 + floor(level / 5) | p. 38 |
| 6 | Heavy / Brutal | +1 / +2, +1 per 5 beyond | +Tier / +2 × Tier, nothing beyond | p. 37-38 |
| 7 | Critical hit | +2 damage | +Tier damage | p. 38 |
| 8 | Skills | 12 skills | 9: Animal → trade Animal Handling; Medicine, Trickery removed | p. 13-15 |
| 9 | Trades | Glassblower | Glassblowing; + Animal Handling (CHA) | p. 15-19 |
| 10 | Passive skills | none | 10 + skill bonus | p. 27 |
| 11 | Movement | Speed 5, Jump = AGI (min 1) | same, + Starting Movement = 2 + AGI | p. 50, 153 |
| 12 | Spend limits | Mana = CM | Mana and Stamina = CM | p. 42-43 |
| 13 | Initiative | AGI + CM | no roll: PCs act first unless half or more are Surprised | p. 148 |
| 14 | Attribute limit | 3 + floor(level / 5) | same, shown as a warning | p. 12 |
| 15 | Conditions | 0.10 list | official list of 20, + Prone, Invisible, Grappled; Exhaustion → Exhausted | p. 163, 177-178 |
| 16 | Rests | refill grit | no grit | p. 42 |

Unchanged and shared with 0.10.5 (`rulesets/shared.ts`): Exhausted (−X on
checks, saves, skills, attack, Save DC and Speed), trade math (attribute +
2 × mastery, highest of several attributes), mastery limit, defenses, Save
DC, attack check, death threshold, bloodied values.

Tests: `tests/rules-0.11.test.ts`.

## Conditions

Both lists live in `rulesets/<version>/conditions.ts`; effects are applied by
`src/engine/conditions.ts`. Removed in 0.11: Disoriented, Frightened,
Incapacitated, Paralyzed, Petrified, Poisoned, Terrified, Weakened.
Immobilized/Grappled/Restrained no longer give DisADV on Agility Saves,
Dazed covers CHA/INT/Spell Checks, Stunned is only −X AP, Blinded works
through the Unseen rules, Doomed ends on a Long Rest, and Unconscious gives
auto-hit crits only within 1 Space. Bleeding/Burning are treated with
Survival.

## Character creator

`rulesets/dc20-0.11/pack.json` is built from the rulebook PDF with
`python3 scripts/build-pack-0.11.py <pdf> src/engine/rulesets/dc20-0.11/pack.json`
(needs pdfplumber). It holds names, page numbers and numbers only: the 13
class tables (levels 1-10), class and subclass features by level, Paragon
and the Martial/Spellcaster Paths (p. 201), 15 ancestries and their trait
costs (the 5 beast ancestries share the general Beast traits), 65 talents,
31 maneuvers and 160 spells. Numbers are read from fixed phrases ("Your HP
maximum increases by 1"). Hand-checked exceptions are in `EXTRA`, `GRANTS`
and `CHOICES` in the script. Tests: `tests/build-0.11.test.ts`.

Options inside features (Monk Stances, Divine Domains, Favored Terrains,
Spellblade Disciplines, Sorcerous Origins, Pact Boons, Runes, Concoctions,
and the talents that add more of them) are listed by hand in
`scripts/dc20_options.py`: how many to pick and how the options are laid
out in the text. Each option becomes an item (`t: "option"`, `of` its
feature) with its own numbers, which apply only while the feature is
active. Monk Stance and Concoction numbers are never applied (they only
hold while in the stance or after drinking). Talents the rulebook lets you take
more than once, and options it lets you pick more than once (Origin
Increase options, the Magic domain, Improved Pact Boons), have `r: true` and
a count (`build.n`) that multiplies their numbers, picks and limits.

## Full rules text

Not in this repository. `build-pack-0.11.py` with a third argument writes a
private text file (HTML per item id). The GM loads it in Party > Rules text;
it's kept in IndexedDB in that browser and sent, compressed and chunked, to
players over Owlbear broadcast (`src/obr/rulesBook.ts`). The GM's background
page answers players' requests, so the GM's panel can be closed. Players
keep their copy too.

## Full rules pass (v0.28.0)

Checked against the rulebook: formulas (p. 186-189), all 13 class tables,
skills, trades, languages, armor, shields, weapons, combat (p. 32-43),
conditions (p. 177-178), rests (p. 181), paths and Paragon (p. 201), talents.
Changes:

- Mastery Limit (p. 21-23): a Skill or Trade can go 1 step above the normal
  limit, once. It costs 1 extra point of that kind unless a trait or feature
  raises it (pack field `ml`: Roguish Finesse for all Skills, Elven/Dwarven/
  Halfling/Gnomish Trades, Knowledge Divine Domain).
- Rests: Quick Rest added; Long Rest ends Temp HP and Doomed; Full Rest also
  ends Exhaustion. "Spend Rest Points" heals 1 HP per point.
- Bloodied and Well-Bloodied use max HP before Doomed (p. 35).
- Breath Duration (Might, minimum 1). "Death's Door" stat renamed Death Threshold.
- Talents: Swift Berserker +2 Speed, Champion's Resolve +1 all Saves, Divine
  Guidance +1 Skill Point, Steel Fist +1 PD, Pact Armor +1 AD with armor on,
  Coven's Gift learns 1 Curse Spell. Paragon features each give a Talent.
  Talents that say "twice" or "a second time" are repeatable; talent level
  requirements warn.
- A class without a Spell List learns 1 more Spell the first time it takes the
  Spellcaster Path (p. 201).
- Blinded/Deafened no longer auto-fail Awareness (not in the 0.11 text).
- A natural 1 attack notes Exposed for 1 Round (p. 32). Dwarvish spelling.

## Follow-ups (v0.29.0)

- Skills from class and ancestry: in 0.11 these are all Skill/Trade/Language
  Points (already applied). Direct grants are languages only: Cypher Speech
  (+2 Language Points for a Mortal language) and Alien Comprehension (Fluent in
  Deep Speech, pack field `fl`).
- Heavy Armor (p. 165 Rigid): DisADV on Agility Saves preselected while worn
  (`ruleset.gearEdges`).
- Attribute methods (p. 12): Point Buy, Standard Array (3/1/0/−2 + 2 points),
  Roll (enter 1d6−3 results + 2 points), stored in `build.base`.
- Grit Talent (p. 191): 4 Grit Points tracker, shown only with the talent,
  refilled on a Long or Full Rest.

## Play helpers (v0.30.0)

- "Active now" switches (rulesets/dc20-0.11/states.ts, stored in `build.on`):
  Raging (p. 227: PD/AD −5, ADV on Might and Agility Saves, plus talent and
  Spirit Guardian add-ons) and each picked Monk Stance (p. 256, one at a time;
  Gazelle +3 Speed/Jump, Turtle ADV Might Saves; Mystic Soul Expert +2
  Speed/Jump in any Stance). Wild Form isn't modelled (own stat block).
- Death's Door (p. 35-36): dropping to 0 HP adds Exhausted 1; a box shows the
  rules and a Death Save roll that explains the result.
- Spell Attacks carry their Hit damage (pack field `dmg`), so the roll shows
  Hit/Heavy/Brutal damage with the damage type.
- Sorcerer subclasses: optional Paragon Flavor Feature (+1 Trade Point).
- v0.31.0: the 🎲 on a spell or maneuver also pays its base MP/SP cost
  ("X MP (minimum of 1)" pays 1). Nothing is taken if there isn't enough; the
  roll notes say when the cost is over the spend limit. Enhancements are paid
  by hand with − on Mana/Stamina.
