// Lantern Maze — game state and rules.
//
// You are the keeper of a mossy stone maze. Collect every brass key, then
// reach the golden exit gate before your lantern oil runs out. The map on
// the right fills in as you explore; shades drift the corridors and drink
// your oil; chalk marks and a compass help you not walk in circles. Every
// run is timed and its moves counted, and each level is a bigger maze with
// more keys, more shades and a thirstier lantern.

import { makeRng } from './rng.js';
import { generateMaze, placeLandmarks, findPath, bfsDistances, isOpen, DIRS } from './maze.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { drawScene, mazeLayout, buttonRects, centreButtonRect, formatTime } from './render.js';

const LEVELS = [
  { name: 'Ember Hollow', cols: 19, rows: 13, keys: 2, flasks: 2, shades: 0, oil: 100, drain: 0.5 },
  { name: 'Mossdeep', cols: 23, rows: 15, keys: 3, flasks: 3, shades: 1, oil: 100, drain: 0.65 },
  { name: 'The Sunken Vault', cols: 27, rows: 17, keys: 3, flasks: 3, shades: 2, oil: 92, drain: 0.8 },
  { name: 'Gloamspire', cols: 29, rows: 19, keys: 4, flasks: 4, shades: 3, oil: 92, drain: 0.9 },
];

/** Level table, then endless growth past the named levels. */
function levelConfig(level) {
  if (level <= LEVELS.length) return LEVELS[level - 1];
  const extra = level - LEVELS.length;
  return {
    name: `Gloamspire Deep ${extra}`,
    cols: Math.min(31, 29 + extra * 2), rows: Math.min(21, 19 + extra),
    keys: 4, flasks: 4, shades: Math.min(5, 3 + extra), oil: 90, drain: 0.95,
  };
}

class LanternMaze {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sound = new SoundBank();
    this.input = new Input(canvas, this);
    this.muted = false;
    this.compassOn = true;
    this.frozen = false;
    this.score = 0;
    this.lastFrame = performance.now();
    const params = new URLSearchParams(location.search);
    const seed = params.has('seed') ? Number(params.get('seed')) : (Math.random() * 2 ** 31) | 0;
    this.startLevel(1, seed);
    this.state = 'title';
    if (params.has('shot')) this.stageScreenshot(params.get('shot'), seed);
    canvas.focus();
    requestAnimationFrame((now) => this.frame(now));
  }

  /** Build a fresh maze for `level` from `seed` and reset the run. */
  startLevel(level, seed) {
    const cfg = levelConfig(level);
    this.level = level;
    this.levelName = cfg.name;
    this.seed = seed;
    this.cols = cfg.cols;
    this.rows = cfg.rows;
    this.drain = cfg.drain;
    const rng = makeRng(seed + level * 7919);
    this.rng = rng;
    this.grid = generateMaze(cfg.cols, cfg.rows, rng);
    const marks = placeLandmarks(this.grid, rng, {
      keyCount: cfg.keys, flaskCount: cfg.flasks, shadeCount: cfg.shades,
    });
    this.exit = marks.exit;
    this.exitDistance = marks.distFromStart[this.exit.y][this.exit.x];
    this.keys = marks.keys.map((k) => ({ ...k, taken: false }));
    this.keysTotal = this.keys.length;
    this.keysHeld = 0;
    this.flasks = marks.flasks.map((f) => ({ ...f, taken: false }));
    this.shades = marks.shades.map((s, i) => ({
      x: s.x + 0.5, y: s.y + 0.5, tx: s.x, ty: s.y,
      spawn: { ...s }, phase: i * 2.4, wait: 0,
    }));
    this.player = { x: 1.5, y: 1.5, face: 1, invuln: 0, cellX: 1, cellY: 1 };
    this.explored = new Set();
    this.floorCount = this.grid.flat().filter((t) => t === 0).length;
    this.chalk = [];
    this.path = [];
    this.particles = [];
    this.time = 0;
    this.moves = 0;
    this.oil = cfg.oil;
    this.message = '';
    this.messageUntil = 0;
    this.gateWarnedAt = -10;
    this.shake = 0;
    this.flash = 0;
    this.stars = 0;
    this.state = 'playing';
    this.markExplored();
    this.updateCompass();
  }

  get exploredCount() {
    let n = 0;
    for (const key of this.explored) {
      if (this.grid[Math.floor(key / this.cols)][key % this.cols] === 0) n++;
    }
    return n;
  }

  /** Ink every tile within lantern sight of the keeper into the map. */
  markExplored() {
    const r = 2.7;
    const cx = Math.floor(this.player.x), cy = Math.floor(this.player.y);
    for (let y = cy - 3; y <= cy + 3; y++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) continue;
        if (Math.hypot(x + 0.5 - this.player.x, y + 0.5 - this.player.y) <= r) {
          this.explored.add(y * this.cols + x);
        }
      }
    }
  }

  /** Compass points at the nearest key still out there, then the gate. */
  updateCompass() {
    const dist = bfsDistances(this.grid, Math.floor(this.player.x), Math.floor(this.player.y));
    let best = null;
    for (const key of this.keys) {
      if (key.taken) continue;
      const d = dist[key.y][key.x];
      if (d >= 0 && (!best || d < best.d)) best = { x: key.x, y: key.y, d, label: 'KEY' };
    }
    this.compassTarget = best || { x: this.exit.x, y: this.exit.y, label: 'EXIT' };
  }

  toast(text, seconds = 2.4) {
    this.message = text;
    this.messageUntil = performance.now() + seconds * 1000;
    const status = document.getElementById('status');
    if (status) status.textContent = text;
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.frozen) this.update(dt);
    drawScene(this.ctx, this, now);
    requestAnimationFrame((t) => this.frame(t));
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.updateParticles(dt);
    if (this.state !== 'playing') return;
    this.time += dt;
    this.player.invuln = Math.max(0, this.player.invuln - dt);
    const dashing = this.input.dash && this.oil > 0;
    this.oil -= this.drain * dt * (dashing ? 2.7 : 1);
    if (this.oil <= 0) {
      this.oil = 0;
      this.state = 'lost';
      this.sound.lose();
      return;
    }
    this.movePlayer(dt, dashing);
    this.updateShades(dt);
    this.checkPickups();
    this.checkExit();
  }

  /** Smooth walking with wall sliding; keyboard or click-path steering. */
  movePlayer(dt, dashing) {
    let [dx, dy] = this.input.direction();
    if (dx === 0 && dy === 0 && this.path.length > 0) {
      const [tx, ty] = this.path[0];
      const vx = tx + 0.5 - this.player.x;
      const vy = ty + 0.5 - this.player.y;
      const len = Math.hypot(vx, vy);
      if (len < 0.08) this.path.shift();
      else { dx = vx / len; dy = vy / len; }
    }
    if (dx === 0 && dy === 0) return;
    const speed = dashing ? 7.0 : 4.35;
    const beforeX = this.player.x, beforeY = this.player.y;
    this.tryMove(dx * speed * dt, 0);
    this.tryMove(0, dy * speed * dt);
    if (Math.abs(this.player.x - beforeX) + Math.abs(this.player.y - beforeY) < 0.0005) {
      if (performance.now() - (this.lastBump || 0) > 320) {
        this.lastBump = performance.now();
        this.sound.bump();
        this.shake = Math.max(this.shake, 0.14);
      }
      this.path = [];
      return;
    }
    if (dx !== 0) this.player.face = dx > 0 ? 1 : -1;
    this.sound.step(dashing);
    const cellX = Math.floor(this.player.x), cellY = Math.floor(this.player.y);
    if (cellX !== this.player.cellX || cellY !== this.player.cellY) {
      this.player.cellX = cellX;
      this.player.cellY = cellY;
      this.moves++;
      this.markExplored();
      this.updateCompass();
    }
  }

  /** Move by (mx, my) unless the keeper's circle would enter a wall tile. */
  tryMove(mx, my) {
    const r = 0.32;
    const nx = this.player.x + mx;
    const ny = this.player.y + my;
    for (let ty = Math.floor(ny - r); ty <= Math.floor(ny + r); ty++) {
      for (let tx = Math.floor(nx - r); tx <= Math.floor(nx + r); tx++) {
        if (isOpen(this.grid, tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(nx, tx + 1));
        const nearY = Math.max(ty, Math.min(ny, ty + 1));
        if (Math.hypot(nx - nearX, ny - nearY) < r) return;
      }
    }
    this.player.x = nx;
    this.player.y = ny;
  }

  /** Shades drift tile to tile, hunting when the keeper is near. */
  updateShades(dt) {
    const speed = 2.05 + this.level * 0.16;
    const distToPlayer = bfsDistances(this.grid,
      Math.floor(this.player.x), Math.floor(this.player.y));
    for (const shade of this.shades) {
      const vx = shade.tx + 0.5 - shade.x;
      const vy = shade.ty + 0.5 - shade.y;
      const len = Math.hypot(vx, vy);
      if (len > 0.03) {
        shade.x += vx / len * speed * dt;
        shade.y += vy / len * speed * dt;
      } else {
        const cx = Math.floor(shade.x), cy = Math.floor(shade.y);
        const options = DIRS
          .map(([dx, dy]) => [cx + dx, cy + dy])
          .filter(([x, y]) => isOpen(this.grid, x, y));
        if (options.length === 0) continue;
        const hunt = distToPlayer[cy][cx] >= 0 && distToPlayer[cy][cx] <= 7;
        let next;
        if (hunt) {
          next = options.reduce((a, b) =>
            (distToPlayer[b[1]][b[0]] < distToPlayer[a[1]][a[0]] ? b : a));
        } else {
          next = options[Math.floor(this.rng() * options.length)];
        }
        [shade.tx, shade.ty] = next;
      }
      if (this.player.invuln <= 0 &&
          Math.hypot(shade.x - this.player.x, shade.y - this.player.y) < 0.55) {
        this.oil = Math.max(0, this.oil - 18);
        this.player.invuln = 2;
        this.flash = 0.34;
        this.shake = 0.55;
        this.sound.shadeHit();
        this.toast('A shade drank your oil! −18');
        this.burst(this.player.x, this.player.y, '#a78bfa', 16);
        shade.x = shade.spawn.x + 0.5;
        shade.y = shade.spawn.y + 0.5;
        shade.tx = shade.spawn.x;
        shade.ty = shade.spawn.y;
      }
    }
  }

  checkPickups() {
    for (const key of this.keys) {
      if (!key.taken && Math.hypot(key.x + 0.5 - this.player.x, key.y + 0.5 - this.player.y) < 0.55) {
        key.taken = true;
        this.keysHeld++;
        this.score += 150;
        this.sound.key();
        this.burst(key.x + 0.5, key.y + 0.5, '#ffc94d', 18);
        this.toast(this.keysHeld >= this.keysTotal
          ? 'Every key found — the gate is open!'
          : `Brass key ${this.keysHeld} of ${this.keysTotal}`);
        this.updateCompass();
      }
    }
    for (const flask of this.flasks) {
      if (!flask.taken && Math.hypot(flask.x + 0.5 - this.player.x, flask.y + 0.5 - this.player.y) < 0.55) {
        flask.taken = true;
        this.oil = Math.min(100, this.oil + 28);
        this.score += 40;
        this.sound.flask();
        this.burst(flask.x + 0.5, flask.y + 0.5, '#ffb347', 12);
        this.toast('Oil flask! Lantern +28');
      }
    }
  }

  checkExit() {
    const near = Math.hypot(this.exit.x + 0.5 - this.player.x,
      this.exit.y + 0.5 - this.player.y) < 0.6;
    if (!near) return;
    if (this.keysHeld < this.keysTotal) {
      if (this.time - this.gateWarnedAt > 2.5) {
        this.gateWarnedAt = this.time;
        const missing = this.keysTotal - this.keysHeld;
        this.toast(`The gate needs ${missing} more key${missing > 1 ? 's' : ''}`);
        this.sound.gateLocked();
      }
      return;
    }
    this.state = 'won';
    const par = this.exitDistance / 2.1 + this.keysTotal * 9;
    this.stars = this.time <= par ? 3 : this.time <= par * 1.7 ? 2 : 1;
    this.score += Math.max(100, Math.round(700 - this.time * 3)) + Math.round(this.oil * 4);
    this.sound.win();
    for (const color of ['#ffc94d', '#2ec4a6', '#f5e6c8', '#a78bfa']) {
      this.burst(this.exit.x + 0.5, this.exit.y + 0.5, color, 22);
    }
    this.toast(`Out in ${formatTime(this.time)} with ${this.moves} moves!`);
  }

  burst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 2.4;
      this.particles.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.8,
        life: 0.7 + Math.random() * 0.6, maxLife: 1.3,
        color, size: 2 + Math.random() * 3.4,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.6 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ---- player actions, wired up in input.js ----

  cancelPath() { this.path = []; }

  dropChalk() {
    if (this.state !== 'playing') return;
    const x = Math.floor(this.player.x), y = Math.floor(this.player.y);
    if (this.chalk.some((m) => m.x === x && m.y === y)) return;
    this.chalk.push({ x, y });
    if (this.chalk.length > 14) this.chalk.shift();
    this.sound.chalk();
    this.toast('Chalk mark dropped', 1.1);
  }

  toggleCompass() {
    this.compassOn = !this.compassOn;
    this.toast(`Compass ${this.compassOn ? 'on' : 'off'}`, 1.1);
  }

  togglePause() {
    if (this.state === 'playing') this.state = 'paused';
    else if (this.state === 'paused') this.state = 'playing';
  }

  toggleMute() {
    this.muted = !this.muted;
    this.sound.muted = this.muted;
    this.toast(`Sound ${this.muted ? 'off' : 'on'}`, 1.1);
  }

  restartLevel() {
    const score = this.score;
    this.startLevel(this.level, this.seed);
    this.score = score;
    this.toast('Back to the start of the maze', 1.4);
  }

  newMaze() {
    const score = this.score;
    this.startLevel(this.level, (Math.random() * 2 ** 31) | 0);
    this.score = score;
    this.toast('A new maze, same keeper', 1.4);
  }

  /** Enter / centre button: play, next level, or try again. */
  confirm() {
    if (this.state === 'title') {
      this.state = 'playing';
      this.toast(`Find ${this.keysTotal} brass keys, then the gate!`);
    } else if (this.state === 'won') {
      const score = this.score;
      this.startLevel(this.level + 1, (Math.random() * 2 ** 31) | 0);
      this.score = score;
      this.toast(`Level ${this.level} · ${this.levelName}`);
    } else if (this.state === 'lost') {
      this.restartLevel();
    } else if (this.state === 'paused') {
      this.state = 'playing';
    }
  }

  /** Mouse: panel buttons, overlay button, or click-to-walk a corridor. */
  clickAt(x, y) {
    for (const b of buttonRects()) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (b.id === 'new') this.newMaze();
        if (b.id === 'pause') this.togglePause();
        if (b.id === 'sound') this.toggleMute();
        if (b.id === 'compass') this.toggleCompass();
        return;
      }
    }
    if (this.state !== 'playing') {
      const b = centreButtonRect();
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) this.confirm();
      return;
    }
    const layout = mazeLayout(this.cols, this.rows);
    const tx = Math.floor((x - layout.ox) / layout.cell);
    const ty = Math.floor((y - layout.oy) / layout.cell);
    if (!isOpen(this.grid, tx, ty)) return;
    const path = findPath(this.grid,
      Math.floor(this.player.x), Math.floor(this.player.y), tx, ty);
    if (path && path.length > 0) {
      this.path = path;
      this.toast(`Walking ${path.length} tiles…`, 1.0);
    }
  }

  /**
   * Stage a real mid-run moment for a screenshot (?shot=cover|deep|win|start):
   * the keeper is walked along the true route so the explored map, timer,
   * move count and pickups all match a run that could have happened.
   */
  stageScreenshot(name, seed) {
    const stage = (level, fraction, held, time, moves, oil, score) => {
      this.startLevel(level, seed);
      const route = findPath(this.grid, 1, 1, this.exit.x, this.exit.y) || [];
      // Walk the true errand first — out to each key already held — so the
      // explored map spreads the way a real run's map would.
      const walk = (path) => {
        for (const [x, y] of path || []) {
          this.player.x = x + 0.5;
          this.player.y = y + 0.5;
          this.markExplored();
        }
      };
      let at = [1, 1];
      for (const key of this.keys.slice(0, held)) {
        walk(findPath(this.grid, at[0], at[1], key.x, key.y));
        at = [key.x, key.y];
      }
      const upto = Math.max(1, Math.floor(route.length * fraction));
      for (let i = 0; i < upto; i++) {
        this.player.x = route[i][0] + 0.5;
        this.player.y = route[i][1] + 0.5;
        this.markExplored();
        if (i % 14 === 6) this.chalk.push({ x: route[i][0], y: route[i][1] });
      }
      this.player.cellX = Math.floor(this.player.x);
      this.player.cellY = Math.floor(this.player.y);
      this.player.face = 1;
      this.keys.slice(0, held).forEach((k) => { k.taken = true; });
      this.keysHeld = held;
      this.time = time;
      this.moves = moves;
      this.oil = oil;
      this.score = score;
      this.state = 'playing';
      this.updateCompass();
      return route;
    };
    if (name === 'cover') {
      stage(2, 0.62, 2, 67.4, 84, 63, 1240);
      this.toast('Brass key 2 of 3', 60);
    } else if (name === 'deep') {
      const route = stage(3, 0.46, 1, 118.2, 156, 41, 980);
      // Bring the shades into the explored dark ahead of the keeper.
      this.shades.forEach((shade, i) => {
        const tile = route[Math.min(route.length - 1, Math.floor(route.length * (0.52 + i * 0.1)))];
        if (tile) {
          shade.x = tile[0] + 0.5; shade.y = tile[1] + 0.5;
          shade.tx = tile[0]; shade.ty = tile[1];
          const keepX = this.player.x, keepY = this.player.y;
          this.player.x = shade.x; this.player.y = shade.y;
          this.markExplored();
          this.player.x = keepX; this.player.y = keepY;
        }
      });
      this.toast('A shade is near — keep the lantern up', 60);
    } else if (name === 'win') {
      stage(1, 1, 2, 48.6, 71, 57, 1610);
      this.player.x = this.exit.x + 0.5;
      this.player.y = this.exit.y + 0.5;
      this.markExplored();
      this.stars = 3;
      this.state = 'won';
      for (const color of ['#ffc94d', '#2ec4a6', '#f5e6c8']) {
        this.burst(this.exit.x + 0.5, this.exit.y + 0.5, color, 16);
      }
    } else {
      this.startLevel(1, seed);
      this.state = 'title';
    }
    this.frozen = true;
  }
}

new LanternMaze(document.getElementById('game'));
