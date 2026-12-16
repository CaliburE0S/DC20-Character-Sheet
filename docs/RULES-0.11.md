# DC20 0.11 draft ruleset

`src/engine/rulesets/dc20-0.11/` is a **preview** built before the official
0.11 release. Source: the 0.11 work in the DC20 Foundry system
(pazindorb/dc20rpg, MIT), branch `features`, commit `bb5ca52`
("0.11.0.0 changes - part 19", 2026-12-15). That branch is unfinished, so
every line below must be checked against the official 0.11 changelog.

## How it slides in

- Registered in `src/engine/index.ts` with `preview: true`. New characters
  still start on `dc20-0.10.5` (`LATEST_RULESET`).
- The GM turns it on in Party > Optional features > **Preview rules**. Then a
  rules selector appears at the bottom of each sheet, and the GM can switch
  every party sheet at once.
- Switching (`src/engine/switchRuleset.ts`) never deletes data. Values the
  target rules don't use (Grit, Medicine, Trickery, Save Points) stay in the
  record and return on switching back. Animal mastery is copied to the
  Animal Handling trade if that trade is empty.
- When 0.11 is final: fix the ruleset from the changelog, set
  `preview: false`, point `LATEST_RULESET` (and `DEFAULT_RULESET` in
  `character.ts`) at it, and use the GM "switch every sheet" button.

## Changes from 0.10.5 (check each one)

| # | Area | 0.10.5 | 0.11 draft | Source in dc20rpg `features` |
|---|------|--------|-----------|------------------------------|
| 1 | Grit | resource, 2 + CHA | removed | dataModel/fields/actor/resources.mjs |
| 2 | Save Points | none | 2 + CHA, up to 3 per attribute save | actorData.mjs savePoints, actor-helpers.mjs _increaseSave |
| 3 | Max HP | class HP + MIG | class HP + 2 × MIG (level 1+) | actor-roll.mjs migHpBonus |
| 4 | Tier | none | 1 + floor(level / 5) | actor-calculations.mjs |
| 5 | Heavy / Brutal | +1 / +2, +1 per 5 beyond | +Tier / +2 × Tier, nothing beyond | subsystems/target/target.mjs |
| 6 | Critical hit | +2 damage | +Tier damage | target.mjs |
| 7 | Skills | 12 skills | 9: Animal → trade Animal Handling; Medicine, Trickery removed | settings/skillConfig.mjs |
| 8 | Passive skills | none | modifier + 10 | actor-calculations.mjs |
| 9 | Movement | speed, jump | speed, Starting Movement = 2 + AGI; jump not tracked | actor-calculations.mjs |
| 10 | Conditions | full list | Disoriented, Frightened, Incapacitated, Paralyzed, Petrified, Terrified, Weakened removed | helpers/config.mjs, status-config.mjs |
| 11 | Rests | refill grit | no grit | resources.mjs |
| 12 | Initiative | AGI + CM | **unverified**: the branch has no initiative check yet; kept AGI + CM | — |

Unchanged and shared with 0.10.5 (`rulesets/shared.ts`): exhaustion (−1 per
stack to checks, saves, skills, attack), trade math (attribute + 2 ×
mastery, highest of several attributes), mastery limit, defenses, save DC,
attack check, death threshold, bloodied values.

Tests: `tests/rules-0.11.test.ts`.

## Condition effects (0.11 vs 0.10.5)

Both lists live in `rulesets/<version>/conditions.ts`; effects are applied by
`src/engine/conditions.ts`. In the 0.11 draft: Immobilized/Grappled/Restrained
no longer give DisADV on Agility Saves, Dazed covers CHA/INT/Spell Checks,
Stunned is only −X AP, Charmed and Taunted are broader, Unconscious no longer
gives ADV to all attacks against you (only auto-hit crits within 1 Space),
and Bleeding/Burning are treated with Survival.
