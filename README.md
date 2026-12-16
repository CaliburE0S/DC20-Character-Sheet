# DC20 Character Sheet for Owlbear Rodeo

A DC20 (Beta 0.10.5) character sheet extension for [Owlbear Rodeo](https://www.owlbear.rodeo).

**Install in Owlbear:** Profile → Add Extension → paste
`https://calibure0s.github.io/DC20-Character-Sheet/manifest.json`

## Dice

Clicking a check, save, skill or attack opens the Dice window with the d20, modifier and advantage already picked; the player presses Roll there. This uses a patched copy of Owlbear's official **Dice** extension (in [`dice/`](dice/), GPL-3.0). Install it **instead of** the official Dice:

`https://calibure0s.github.io/DC20-Character-Sheet/dice/manifest.json`

If it isn't installed, the sheet shows what to roll (for example `2d20 keep highest +5`) and never fakes a roll.

## Where your character is saved

Every change is saved automatically in several places:

1. **Owlbear room storage.** Compressed, shared with the GM, and kept with the room.
2. **The player's browser.** Written instantly on every edit. If the room copy is ever missing or older, it gets restored from here the next time the sheet opens.
3. **The GM's browser.** Whenever the GM has the sheet open, every character is backed up automatically, with a rolling history. Characters stay in this backup even after they're deleted from the room.
4. **JSON export/import.** The last resort: export one character, or (GM) back up the whole party to one file.

Owlbear gives every room 16 kB of storage, shared by all extensions. The GM view shows how much of it is in use.

## Development

```bash
npm install
npm run dev     # then add http://localhost:5173/DC20-Character-Sheet/manifest.json in Owlbear
npm test
npm run check
npm run build
```

## Layout

- `src/engine/`: the character data model and (from chunk 2) the DC20 rules engine. It has no UI or Owlbear code. Version-specific rules go in `src/engine/rulesets/<version>/`.
- `src/storage/`: saving, syncing, backups and JSON files.
- `src/obr/`: the Owlbear Rodeo SDK integration.
- `src/ui/`: Svelte components.

## Credits and licenses

The `dice/` folder is a separate GPL-3.0 program: Dice by Owlbear Rodeo, with the roll API from maxcrash72/dnd-dice.

Rules logic is adapted from the [DC20 Foundry VTT system](https://github.com/pazindorb/dc20rpg) by Patryk Błoniarz (MIT). No DC20 rule text is bundled. DC20 is a game by The Dungeon Coach.
