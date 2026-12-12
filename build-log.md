# Build log — Lantern Maze

Entry for make.fun `best-maze-game-20261212-1200` ($100, 50 paid places, deadline 2026-12-13T12:00Z).

## Idea selection

The judge compares screenshots first, so the design had to show all four
required elements in one glance: a visible maze, a marked exit, a map that
fills as you go, and a timed, counted run. Ideas considered: a first-person
raycast maze (exit and map hard to read in a still), a hex-tile garden maze
(pretty, but movement and walls read poorly when shrunk), and a top-down
lantern-lit stone maze with a parchment minimap panel. The last won: the
whole maze, the golden EXIT gate, the filling map and the TIME / MOVES HUD
are all legible in the cover screenshot, and lantern darkness plus oil gives
wrong turns a real cost.

## What was built

- Seeded braided mazes (recursive backtracker + loop carving), BFS-placed
  exit / brass keys / oil flasks / shades, click-to-walk pathfinding.
- Smooth keeper movement with wall sliding, dash, chalk marks, labelled
  compass, hunting shades, oil economy, stars against par, growing levels.
- Canvas-only art (no image files), synthesised WebAudio sound, zero network
  requests, source split by job: main / maze / render / input / audio / rng.
- `main.ts` hand-in per the kit starter: copies `game/` + `screenshots/` to
  the output dir and writes `dossier.json` via `vendor/makefun-game.ts`
  (copied from the kit unchanged, sha256 verified against kit.json).

## Screenshots

Four real renders from headless Chrome at 1280x800, staged through the game's
own `?shot=` modes (the keeper is walked along true routes so the explored
map, timer, moves and pickups match a real run), converted to JPEG:
`1-cover.jpg` (level 2 mid-run), `2-deep.jpg` (level 3 with shades),
`3-win.jpg` (gate opens, 3 stars), `4-start.jpg` (title over the maze).

## Revision after first render

First screenshots were too dark to read when shrunk and the controls column
overflowed the panel. Fixed: lighter darkness (unexplored 0.82 -> 0.60),
brighter stone/floor, exit gate drawn after darkness so it glows through,
controls text fitted, compass label offset along its arrow, and screenshot
staging now walks to held keys first so the explored map spreads naturally.
Re-rendered and re-checked all four shots.

## Tests

- `node --check` passes on every game module.
- Maze logic: 160 generated mazes across all level sizes — every floor tile
  reachable, every key and the exit pathable, shade counts exact.
- No `http(s)://`, `fetch`, XHR or WebSocket references anywhere in `game/`.
- Hand-in run twice to separate output dirs: byte-identical trees, dossier
  740,386 bytes, `game/` + 4 screenshots + `dossier.json` all present.
- Normal page load in headless Chrome renders with no JS errors.
