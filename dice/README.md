# Dice (DC20 sheet)

This is a patched copy of the official [Dice](https://github.com/owlbear-rodeo/dice) extension for Owlbear Rodeo, made by Owlbear Rodeo. The dice, physics and animation are unchanged. It adds a **roll API** so the DC20 character sheet can throw real 3D dice.

The roll API (`src/api/`) and self tray (`src/plugin/SelfTray.tsx`) come from [maxcrash72/dnd-dice](https://github.com/maxcrash72/dnd-dice), a GPL-3.0 fork of the same extension.

**License:** GPL-3.0 (see `LICENSE`). This folder is a separate program from the character sheet, and the two only talk over a message channel.

## Install

In Owlbear Rodeo, go to Profile → Extensions → Add Extension, and use:

```
https://calibure0s.github.io/DC20-Character-Sheet/dice/manifest.json
```

Use it **instead of** the official Dice in your room. This copy stores rolls under its own keys, so players on the official Dice won't see rolls made with this one, and the reverse is also true.

## Changes from the original

- `src/api/`: a roll API over `BroadcastChannel("io.github.calibure0s.dc20-dice/api")`. It's same-origin only (`https://calibure0s.github.io`). See `src/api/protocol.ts`.
- `src/plugin/SelfTray.tsx`: a small tray that shows rolls requested through the API.
- Metadata keys: `io.github.calibure0s.dc20-dice/...`
- Served from `/DC20-Character-Sheet/dice/` on GitHub Pages. Uses Vite 4.5, because Vite 3 doesn't build on current Node.
