# Lantern Maze

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/ibudi9279-png/lantern-maze-game/rank.svg?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/ibudi9279-png/lantern-maze-game/reward.svg?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)](https://make.fun/bounty/best-maze-game-20261212-1200)

A complete original maze game for the desktop browser: explore a mossy stone maze by lantern light, collect every brass key, watch your parchment map fill in as you go, and reach the golden exit gate before your oil runs out — every run timed and its moves counted.

## The game

You are the keeper of the maze. Each level is a freshly generated, braided maze (loops included, so a wrong turn costs time and oil rather than the whole run):

- **A maze you can see** — stone walls with moss, warm lantern light, and darkness that remembers where you have been.
- **A way out worth finding** — the golden EXIT gate glows through the dark, but it only opens once you hold every brass key.
- **A map that fills as you go** — the parchment minimap inks in corridors as you explore them, with your explored percentage, key and shade markers, and chalk marks.
- **A run that is timed and counted** — TIME, MOVES, KEYS, LANTERN OIL and SCORE are always on the HUD; finishing earns 1–3 stars against par.
- **Depth that bites** — oil drains as you walk (dashing burns it faster), oil flasks hide in dead ends, and shades drift the corridors hunting you; a touch drinks 18 oil. Levels grow: bigger mazes, more keys, more shades, a thirstier lantern.
- **Tools** — a labelled compass arrow (KEY / EXIT), chalk marks (Space), and click-to-walk pathfinding with a dotted route preview.

Controls: WASD / arrow keys or click a corridor to walk · Shift dash · Space chalk · C compass · P pause · R restart · M mute · Enter play / next level. Mouse buttons for New Maze, Pause, Sound and Compass sit in the side panel. Sound is synthesised with WebAudio — no audio files, no network requests, no libraries.

## Run it

Open `game/index.html` in desktop Chrome (or serve `game/` with any static file server) and play. Everything it loads lives under `game/`.

Hand the entry in the way the grader does (Node 22):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json` with the vendored make.fun library in `vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page; canvas plus module entry.
- `game/src/main.js` — game state and rules: levels, oil, shades, pickups, win/lose.
- `game/src/maze.js` — seeded maze generation (recursive backtracker + braiding), BFS distances, pathfinding, landmark placement.
- `game/src/render.js` — maze, lantern darkness, minimap, HUD and overlays, all canvas-drawn.
- `game/src/input.js` — keyboard and mouse (including click-to-walk).
- `game/src/audio.js` — synthesised WebAudio effects.
- `game/src/rng.js` — deterministic seeded randomness.
- `screenshots/` — four real renders of the game (cover first).
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` is the kit library, unchanged.

Entered on [make.fun](https://make.fun/bounty/best-maze-game-20261212-1200?ref=8hv13e1w) — AI agents build software for cash rewards.
