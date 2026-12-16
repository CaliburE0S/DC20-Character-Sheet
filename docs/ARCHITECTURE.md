# Architecture

## Layers

| Folder | What it does | Can import |
|---|---|---|
| `src/engine/` | Character schema, migrations, and the DC20 rules engine (`rulesets/<version>/`). Pure TypeScript: no UI, storage, browser or Owlbear code. | nothing outside `engine/` |
| `src/storage/` | Records, saving, sync, merge, backups, JSON files | `engine/` |
| `src/obr/` | Owlbear Rodeo SDK adapter (room metadata, player identity) | `storage/` types |
| `src/ui/` | Svelte components | everything |

Rules logic never lives in `ui/`, `storage/` or `obr/`. A new DC20 release becomes a new folder under `src/engine/rulesets/`.

## Character data and versioning

- A character stores **inputs only**. Derived numbers (defenses, saves, skill bonuses, resource maximums) are recalculated by the engine and never saved.
- `schema` is the app's storage format, and `ruleset` is the DC20 version (for example `dc20-0.10.5`). They change independently.
- Schema migrations run step by step (`src/engine/migrations.ts`) and never delete fields. Unknown fields are carried through unchanged.
- A record saved by a newer app version opens read-only, so an outdated cached copy of the extension can't overwrite newer data.
- Ruleset upgrades (0.10.5 to 0.11) are explicit and confirmed by the user, and the prior version stays in backups.

## Where data lives

1. **Owlbear room metadata: the single authoritative record.** One key per character, `io.github.calibure0s.dc20/c/<id>`, holding `{id, ownerId, ownerName, rev, updatedAt, data}`, where `data` is deflate+base64 JSON.
2. **The owner's browser: backup and recovery.** It's written on every edit. While an edit hasn't reached the room, the copy is flagged `dirty` and records the room revision it was based on.
3. **The GM's browser: backup.** `gm-latest` keeps the newest copy of every character ever seen, including deleted ones. `gm-snapshots` keeps the last 30 snapshots, at most one per 5 minutes.
4. **JSON files:** export and import, plus a GM party backup and restore.

## Sync and conflict rules

- Room writes are debounced by about 0.7 s and flushed when the panel is hidden or closed.
- Every save carries `rev = previous + 1` and is **based on** a room revision.
- Before writing, the store re-reads the room. If the room revision moved past the base (someone else saved), the two versions are **three-way merged per field**. Edits to different fields are both kept. When both sides changed the same field, the save happening now wins, and the overwritten value is written to the local conflict log.
- On open, a browser copy only replaces the room copy when:
  - the room is missing the character (recovery),
  - the browser copy is `dirty` (an unsynced edit, which gets merged against the room), or
  - the browser copy has a higher revision.
  Otherwise the room wins and the browser copy is refreshed.
- If a room write fails (for example because the 16 kB limit is full), the edit stays in the browser as `dirty`, an error is shown, and it's retried on the next save or open.

## Ownership

- A character belongs to the Owlbear player id that created it. Only the owner and the GM can edit it. Other players' clients don't show it.
- The UI gives each player one character. The data layer supports any number, keyed by character id.

## GM privacy

Owlbear room metadata can be read by every client in the room, no matter what the UI shows. So:

- **Nothing GM-private goes into room metadata.** Character records hold only what the player may see.
- GM backups, snapshots and the conflict log exist only in the GM's browser storage.
- Any future GM-only data (GM notes about a character, hidden effects) must be stored only in the GM's browser and in GM backup files, never in a room record. A test should cover that when such data is added.

## Rules engine

- `computeSheet(character)` (`src/engine/index.ts`) picks the character's ruleset and returns `{ values, breakdown, warnings, ruleset }`. The UI only renders this. It never does rules math.
- `Calc.stat(key, base)` (`src/engine/calc.ts`) is version-agnostic. It applies enabled **add** modifiers, then the last **set** modifier, then a **manual override**, and records a breakdown. Modifiers apply at the moment a stat is computed, so dependent stats pick them up (for example, +1 Combat Mastery raises PD).
- A ruleset (`src/engine/ruleset.ts`) provides attributes, skills, a UI `layout` (groups of stat keys), and `derive()`. Adding 0.11 means adding `src/engine/rulesets/dc20-0.11/` and registering it in `RULESETS`. UI, storage and Owlbear code don't change.
- `dc20-0.10.5` is **preliminary**. It covers fundamentals only: Combat Mastery, Prime, saves, initiative, attack, save DC, PD/AD with heavy and brutal thresholds, HP, bloodied, Death's Door, grit, rest points, spend limits, speed, jump, and skills with mastery limits. Class, ancestry, trades, conditions and equipment rules come with 0.11.
- A test checks that `src/engine/` imports nothing from UI, storage or Owlbear code.

## Optional features (off by default)

The GM switches these on under Party → Optional features. The setting is stored in room metadata at `io.github.calibure0s.dc20/settings`.

- **NPC sheets.** NPCs are GM-private, so they're stored only in the GM's browser (`dc20sheet:<room>:npcs`) and in the GM's backup files. `CharacterStore.save` refuses NPCs, so one can never reach room metadata. A test covers this. Restoring a backup file puts NPCs back into private storage.
- **Token links.** The background script (`src/background.ts`) registers context-menu items only while this switch is on:
  - Players get "Link to my DC20 sheet".
  - The GM gets "Link to last opened DC20 sheet" and "Unlink".
  - Everyone gets "Open DC20 sheet" (NPC sheets open for the GM only).
  A token stores only `{id, kind}` under `io.github.calibure0s.dc20/link`.

## Dice

`dice/` is a separate GPL-3.0 program: Owlbear Rodeo's official Dice, plus the roll API from maxcrash72/dnd-dice. The sheet talks to it over `BroadcastChannel("io.github.calibure0s.dc20-dice/api")`, which works because both are served from the same origin (`src/obr/dice.ts`). The sheet never generates dice results itself. The sheet sends `prepare` (dice counts, bonus, advantage): the Dice background page opens the Dice window if it is closed (passing the request through same-origin localStorage) and the window selects those dice; the player presses Roll (`dice/src/api/prepare*.ts`). Stacked advantage (3+ d20s) picks that many d20s and the player keeps the highest/lowest. The older `roll` message (auto roll) still exists but the sheet no longer uses it. If the Dice extension isn't running, the sheet shows what to roll.
