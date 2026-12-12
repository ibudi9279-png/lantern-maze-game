// Maze generation and route-finding for Lantern Maze.
//
// The maze is a tile grid: 1 is a stone wall, 0 is open floor. A recursive
// backtracker carves a perfect maze on the odd lattice, then a few walls are
// knocked through ("braiding") so loops exist and a wrong turn can be undone
// without retracing the whole run. Breadth-first distances place the exit,
// keys and oil flasks where the walk to them is honestly long.

import { randInt, shuffled } from './rng.js';

export const WALL = 1;
export const FLOOR = 0;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** True when (x, y) is inside the grid and open floor. */
export function isOpen(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length && grid[y][x] === FLOOR;
}

/** Carve a braided maze of cols x rows tiles (both odd) from the seeded rng. */
export function generateMaze(cols, rows, rng) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(WALL));
  const stack = [[1, 1]];
  grid[1][1] = FLOOR;
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [cx + dx * 2, cy + dy * 2])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === WALL);
    if (options.length === 0) { stack.pop(); continue; }
    const [nx, ny] = options[randInt(rng, options.length)];
    grid[(cy + ny) / 2][(cx + nx) / 2] = FLOOR;
    grid[ny][nx] = FLOOR;
    stack.push([nx, ny]);
  }
  braid(grid, rng, Math.floor(cols * rows / 28));
  return grid;
}

/** Knock `count` interior walls through so the maze has loops, not just dead ends. */
function braid(grid, rng, count) {
  const rows = grid.length, cols = grid[0].length;
  const candidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== WALL) continue;
      const horizontal = isOpen(grid, x - 1, y) && isOpen(grid, x + 1, y);
      const vertical = isOpen(grid, x, y - 1) && isOpen(grid, x, y + 1);
      if (horizontal !== vertical) candidates.push([x, y]);
    }
  }
  for (const [x, y] of shuffled(rng, candidates).slice(0, count)) grid[y][x] = FLOOR;
}

/** BFS distance (in tiles) from a start tile to every reachable floor tile. */
export function bfsDistances(grid, sx, sy) {
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const queue = [[sx, sy]];
  dist[sy][sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (isOpen(grid, nx, ny) && dist[ny][nx] === -1) {
        dist[ny][nx] = dist[y][x] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

/** Shortest open-tile path from (sx, sy) to (tx, ty), start excluded, or null. */
export function findPath(grid, sx, sy, tx, ty) {
  if (!isOpen(grid, tx, ty)) return null;
  const rows = grid.length, cols = grid[0].length;
  const prev = new Map();
  const seen = new Set([sy * cols + sx]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === tx && y === ty) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, key = ny * cols + nx;
      if (isOpen(grid, nx, ny) && !seen.has(key)) {
        seen.add(key);
        prev.set(key, y * cols + x);
        queue.push([nx, ny]);
      }
    }
  }
  if (!seen.has(ty * cols + tx)) return null;
  const path = [];
  let key = ty * cols + tx;
  while (key !== sy * cols + sx) {
    path.push([key % cols, Math.floor(key / cols)]);
    key = prev.get(key);
  }
  return path.reverse();
}

/**
 * Choose the run's landmarks by walking distance from the start: the exit is
 * the farthest reachable tile, keys sit in far corners away from each other,
 * oil flasks hide in dead ends, and shades wake far from the start.
 */
export function placeLandmarks(grid, rng, { keyCount, flaskCount, shadeCount }) {
  const rows = grid.length, cols = grid[0].length;
  const dist = bfsDistances(grid, 1, 1);
  const floors = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (grid[y][x] === FLOOR && dist[y][x] > 2) floors.push({ x, y, d: dist[y][x] });
    }
  }
  const byFar = floors.slice().sort((a, b) => b.d - a.d);
  const exit = byFar[0];
  const taken = new Set([exit.y * cols + exit.x]);
  const claim = (tile) => { taken.add(tile.y * cols + tile.x); return { x: tile.x, y: tile.y }; };

  // Keys: greedily far from the start and from every key already placed.
  const keys = [];
  const spread = shuffled(rng, byFar.slice(0, Math.max(24, byFar.length >> 2)));
  for (const tile of spread) {
    if (keys.length >= keyCount) break;
    if (taken.has(tile.y * cols + tile.x)) continue;
    if (keys.some((k) => Math.abs(k.x - tile.x) + Math.abs(k.y - tile.y) < 7)) continue;
    keys.push(claim(tile));
  }
  for (const tile of byFar) {
    if (keys.length >= keyCount) break;
    if (!taken.has(tile.y * cols + tile.x)) keys.push(claim(tile));
  }

  // Flasks prefer dead ends (one open neighbour) at a middling distance.
  const deadEnds = floors.filter((t) =>
    DIRS.filter(([dx, dy]) => isOpen(grid, t.x + dx, t.y + dy)).length === 1);
  const flaskPool = shuffled(rng, deadEnds.length >= flaskCount ? deadEnds : floors);
  const flasks = [];
  for (const tile of flaskPool) {
    if (flasks.length >= flaskCount) break;
    if (!taken.has(tile.y * cols + tile.x)) flasks.push(claim(tile));
  }

  const shadePool = shuffled(rng, byFar.slice(0, Math.max(16, byFar.length >> 3)));
  const shades = [];
  for (const tile of shadePool) {
    if (shades.length >= shadeCount) break;
    if (!taken.has(tile.y * cols + tile.x)) shades.push(claim(tile));
  }

  return { exit: { x: exit.x, y: exit.y }, keys, flasks, shades, distFromStart: dist };
}
