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
