// Rendering for Lantern Maze: the stone maze under lantern light, the
// parchment minimap that fills as you explore, the timed-and-counted HUD,
// and the title / win / lantern-out overlays. Everything is drawn with
// canvas shapes — the game ships no image files at all.

import { tileHash } from './rng.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const MAZE_BOX = { x: 24, y: 84, w: 896, h: 692 };
const PANEL_X = 944;

const INK = '#f3ead2';
const GOLD = '#ffc94d';
const TEAL = '#2ec4a6';

/** Tile size and origin that centre a cols x rows maze in the maze box. */
export function mazeLayout(cols, rows) {
  const cell = Math.floor(Math.min(MAZE_BOX.w / cols, MAZE_BOX.h / rows));
  return {
    cell,
    ox: MAZE_BOX.x + Math.floor((MAZE_BOX.w - cell * cols) / 2),
    oy: MAZE_BOX.y + Math.floor((MAZE_BOX.h - cell * rows) / 2),
  };
}

/** Clickable side-panel buttons, shared by drawing and mouse handling. */
export function buttonRects() {
  return [
    { id: 'new', x: PANEL_X + 24, y: 646, w: 128, h: 44 },
    { id: 'pause', x: PANEL_X + 164, y: 646, w: 128, h: 44 },
    { id: 'sound', x: PANEL_X + 24, y: 702, w: 128, h: 44 },
    { id: 'compass', x: PANEL_X + 164, y: 702, w: 128, h: 44 },
  ];
}

/** The big centre button on the title / win / lantern-out overlays. */
export function centreButtonRect() {
  return { x: 372, y: 556, w: 200, h: 56 };
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Draw one whole frame: maze, darkness, actors, HUD, panel, overlay. */
export function drawScene(ctx, game, now) {
  ctx.save();
  ctx.fillStyle = '#0a0d1c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (game.shake > 0) {
    const a = game.shake * 7;
    ctx.translate((Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
  }
  const layout = mazeLayout(game.cols, game.rows);
  drawMazeFrame(ctx, game, layout);
  drawTiles(ctx, game, layout);
  drawPathPreview(ctx, game, layout);
  drawChalkMarks(ctx, game, layout);
  drawPickups(ctx, game, layout, now);
  drawDarkness(ctx, game, layout);
  drawExitBeacon(ctx, game, layout, now);
  drawShades(ctx, game, layout, now);
  drawPlayer(ctx, game, layout, now);
  drawCompass(ctx, game, layout);
  drawParticles(ctx, game, layout);
  ctx.restore();

  drawHud(ctx, game);
  drawSidePanel(ctx, game, now);
  drawToast(ctx, game, now);
  if (game.flash > 0) {
    ctx.fillStyle = `rgba(214, 48, 49, ${Math.min(0.34, game.flash)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (game.state !== 'playing') drawOverlay(ctx, game, now);
}

function tileRect(layout, x, y) {
  return [layout.ox + x * layout.cell, layout.oy + y * layout.cell, layout.cell, layout.cell];
}

function drawMazeFrame(ctx, game, layout) {
  const w = layout.cell * game.cols, h = layout.cell * game.rows;
  ctx.fillStyle = '#11142a';
  ctx.strokeStyle = '#2c3560';
  ctx.lineWidth = 2;
  roundRect(ctx, layout.ox - 10, layout.oy - 10, w + 20, h + 20, 14);
  ctx.fill(); ctx.stroke();
}

function drawTiles(ctx, game, layout) {
  const { cell } = layout;
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      const [px, py] = tileRect(layout, x, y);
      if (game.grid[y][x] === 1) drawWallTile(ctx, game, x, y, px, py, cell);
      else drawFloorTile(ctx, x, y, px, py, cell);
    }
  }
  // The rug where every run begins.
  const [sx, sy] = tileRect(layout, 1, 1);
  ctx.strokeStyle = 'rgba(46, 196, 166, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx + cell / 2, sy + cell / 2, cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
}

function drawFloorTile(ctx, x, y, px, py, cell) {
  ctx.fillStyle = (x + y) % 2 === 0 ? '#2e2750' : '#342c5a';
  ctx.fillRect(px, py, cell, cell);
  const h = tileHash(x, y, 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fillRect(px + h * cell * 0.7, py + tileHash(y, x, 4) * cell * 0.7, 3, 3);
  ctx.strokeStyle = 'rgba(10, 8, 24, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
}

function drawWallTile(ctx, game, x, y, px, py, cell) {
  const h = tileHash(x, y, 1);
  ctx.fillStyle = '#123b38';
  ctx.fillRect(px, py, cell, cell);
  const lift = Math.max(3, cell * 0.14);
  ctx.fillStyle = h > 0.5 ? '#258a73' : '#1f7a66';
  ctx.fillRect(px + 1, py + 1, cell - 2, cell - lift);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fillRect(px + 1, py + 1, cell - 2, 3);
  // Moss freckles, fixed per tile so the stonework is stable.
  ctx.fillStyle = 'rgba(87, 199, 133, 0.55)';
  for (let i = 0; i < 3; i++) {
    const mx = px + 4 + tileHash(x, y, 10 + i) * (cell - 10);
    const my = py + 4 + tileHash(y, x, 20 + i) * (cell - lift - 8);
    ctx.beginPath(); ctx.arc(mx, my, 2.2, 0, Math.PI * 2); ctx.fill();
  }
  if (y + 1 < game.rows && game.grid[y + 1][x] === 0) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(px, py + cell - lift, cell, lift);
  }
}

/** Dotted gold route showing where a mouse click is walking the keeper. */
function drawPathPreview(ctx, game, layout) {
  if (!game.path || game.path.length === 0) return;
  ctx.fillStyle = 'rgba(255, 201, 77, 0.8)';
  for (const [x, y] of game.path) {
    const [px, py] = tileRect(layout, x, y);
    ctx.beginPath();
    ctx.arc(px + layout.cell / 2, py + layout.cell / 2, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawChalkMarks(ctx, game, layout) {
  ctx.strokeStyle = 'rgba(245, 240, 220, 0.9)';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (const mark of game.chalk) {
    const [px, py] = tileRect(layout, mark.x, mark.y);
    const c = layout.cell, m = c * 0.3;
    ctx.beginPath();
    ctx.moveTo(px + m, py + m); ctx.lineTo(px + c - m, py + c - m);
    ctx.moveTo(px + c - m, py + m); ctx.lineTo(px + m, py + c - m);
    ctx.stroke();
  }
}

/** The golden gate: arch, bars and a glow that reads through the dark. */
function drawExitGate(ctx, game, layout, now) {
  const [px, py] = tileRect(layout, game.exit.x, game.exit.y);
  const c = layout.cell;
  const pulse = 0.75 + 0.25 * Math.sin(now / 320);
  const glow = ctx.createRadialGradient(px + c / 2, py + c / 2, 2, px + c / 2, py + c / 2, c * 1.5);
  glow.addColorStop(0, `rgba(255, 201, 77, ${0.5 * pulse})`);
  glow.addColorStop(1, 'rgba(255, 201, 77, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - c, py - c, c * 3, c * 3);
  ctx.fillStyle = '#4a3410';
  roundRect(ctx, px + c * 0.14, py + c * 0.06, c * 0.72, c * 0.9, c * 0.3);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 201, 77, 0.85)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 3; i++) {
    const bx = px + c * (0.32 + i * 0.18);
    ctx.beginPath(); ctx.moveTo(bx, py + c * 0.2); ctx.lineTo(bx, py + c * 0.92); ctx.stroke();
  }
  if (game.keysHeld >= game.keysTotal) {
    ctx.fillStyle = `rgba(255, 236, 170, ${0.55 + 0.3 * pulse})`;
    roundRect(ctx, px + c * 0.24, py + c * 0.16, c * 0.52, c * 0.76, c * 0.22);
    ctx.fill();
  }
}

function drawPickups(ctx, game, layout, now) {
  for (const key of game.keys) {
    if (!key.taken) drawBrassKey(ctx, layout, key.x, key.y, now);
  }
  for (const flask of game.flasks) {
    if (!flask.taken) drawOilFlask(ctx, layout, flask.x, flask.y, now);
  }
}

/** A brass key: ring, stem and two teeth, bobbing over its tile. */
function drawBrassKey(ctx, layout, x, y, now) {
  const [px, py] = tileRect(layout, x, y);
  const c = layout.cell;
  const bob = Math.sin(now / 380 + x * 1.7 + y) * c * 0.05;
  const cx = px + c / 2, cy = py + c / 2 + bob;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, c * 0.75);
  glow.addColorStop(0, 'rgba(255, 201, 77, 0.42)');
  glow.addColorStop(1, 'rgba(255, 201, 77, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - c / 2, py - c / 2, c * 2, c * 2);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.6);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(3, c * 0.1);
  ctx.beginPath(); ctx.arc(-c * 0.17, 0, c * 0.15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-c * 0.04, 0); ctx.lineTo(c * 0.3, 0);
  ctx.moveTo(c * 0.18, 0); ctx.lineTo(c * 0.18, c * 0.15);
  ctx.moveTo(c * 0.3, 0); ctx.lineTo(c * 0.3, c * 0.2);
  ctx.stroke();
  ctx.restore();
}

/** A little oil flask: round bottle, cork, amber fill. */
function drawOilFlask(ctx, layout, x, y, now) {
  const [px, py] = tileRect(layout, x, y);
  const c = layout.cell;
  const cx = px + c / 2, cy = py + c * 0.58 + Math.sin(now / 460 + x + y * 2.1) * c * 0.04;
  ctx.fillStyle = 'rgba(255, 150, 60, 0.30)';
  ctx.beginPath(); ctx.arc(cx, cy, c * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d97b2f';
  ctx.beginPath(); ctx.arc(cx, cy, c * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7b267';
  ctx.fillRect(cx - c * 0.07, cy - c * 0.36, c * 0.14, c * 0.18);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(cx - c * 0.09, cy - c * 0.44, c * 0.18, c * 0.1);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath(); ctx.arc(cx - c * 0.08, cy - c * 0.08, c * 0.05, 0, Math.PI * 2); ctx.fill();
}

/**
 * Lantern darkness: unexplored tiles are near-black, explored tiles stay
 * dimly remembered, and a warm pool of light follows the keeper.
 */
function drawDarkness(ctx, game, layout) {
  const { cell } = layout;
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      const seen = game.explored.has(y * game.cols + x);
      const d = Math.hypot(x + 0.5 - game.player.x, y + 0.5 - game.player.y);
      let alpha;
      if (!seen) alpha = 0.6;
      else if (d < 2.2) alpha = 0.03;
      else if (d < 4.6) alpha = 0.03 + (d - 2.2) / 2.4 * 0.27;
      else alpha = 0.32;
      if (alpha <= 0.01) continue;
      const [px, py] = tileRect(layout, x, y);
      ctx.fillStyle = `rgba(5, 6, 18, ${alpha})`;
      ctx.fillRect(px, py, cell, cell);
    }
  }
  const px = layout.ox + game.player.x * cell;
  const py = layout.oy + game.player.y * cell;
  const flicker = 1 + Math.sin(performance.now() / 90) * 0.02;
  const glow = ctx.createRadialGradient(px, py, cell * 0.4, px, py, cell * 3.4 * flicker);
  glow.addColorStop(0, 'rgba(255, 176, 71, 0.20)');
  glow.addColorStop(0.55, 'rgba(255, 150, 60, 0.08)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - cell * 3.6, py - cell * 3.6, cell * 7.2, cell * 7.2);
}

/** EXIT label and key sparkles stay readable even in unexplored dark. */
function drawExitBeacon(ctx, game, layout, now) {
  drawExitGate(ctx, game, layout, now);
  const [px, py] = tileRect(layout, game.exit.x, game.exit.y);
  const c = layout.cell;
  ctx.font = `800 ${Math.max(13, c * 0.42)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(20, 12, 0, 0.85)';
  const labelY = py - 5 + Math.sin(now / 420) * 2;
  ctx.strokeText('EXIT', px + c / 2, labelY);
  ctx.fillStyle = GOLD;
  ctx.fillText('EXIT', px + c / 2, labelY);
  for (const key of game.keys) {
    if (key.taken || !game.explored.has(key.y * game.cols + key.x)) continue;
    const [kx, ky] = tileRect(layout, key.x, key.y);
    ctx.fillStyle = 'rgba(255, 224, 138, 0.95)';
    ctx.beginPath();
    ctx.arc(kx + c / 2, ky + c / 2, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Shades: ink-dark blobs with violet eyes that drift through corridors. */
function drawShades(ctx, game, layout, now) {
  const c = layout.cell;
  for (const shade of game.shades) {
    const px = layout.ox + shade.x * c;
    const py = layout.oy + shade.y * c + Math.sin(now / 300 + shade.phase) * c * 0.05;
    const r = c * 0.34;
    const glow = ctx.createRadialGradient(px, py, 1, px, py, r * 2.1);
    glow.addColorStop(0, 'rgba(124, 77, 255, 0.35)');
    glow.addColorStop(1, 'rgba(124, 77, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - r * 2.1, py - r * 2.1, r * 4.2, r * 4.2);
    ctx.fillStyle = '#171126';
    ctx.beginPath();
    ctx.arc(px, py - r * 0.25, r, Math.PI, 0);
    ctx.lineTo(px + r, py + r * 0.75);
    for (let i = 0; i < 4; i++) {
      const wx = px + r - (i + 0.5) * (r / 2);
      ctx.lineTo(wx, py + r * (i % 2 === 0 ? 0.45 : 0.85));
    }
    ctx.lineTo(px - r, py + r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#c4b5fd';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(px + side * r * 0.36, py - r * 0.3, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The keeper: teal cloak, cream hood, and the lantern that lights the way. */
function drawPlayer(ctx, game, layout, now) {
  const c = layout.cell;
  const px = layout.ox + game.player.x * c;
  const py = layout.oy + game.player.y * c;
  const blink = game.player.invuln > 0 && Math.floor(now / 110) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(px, py + c * 0.34, c * 0.3, c * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#147d74';
  ctx.beginPath();
  ctx.arc(px, py + c * 0.05, c * 0.33, Math.PI, 0);
  ctx.lineTo(px + c * 0.3, py + c * 0.38);
  ctx.lineTo(px - c * 0.3, py + c * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0d4f4a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#f5e6c8';
  ctx.beginPath();
  ctx.arc(px, py - c * 0.18, c * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.stroke();
  ctx.fillStyle = '#3a2c1c';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(px + side * c * 0.09 + game.player.face * c * 0.04, py - c * 0.18, c * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  // The lantern, held out toward the facing side.
  const lx = px + game.player.face * c * 0.42;
  const ly = py + c * 0.14 + Math.sin(now / 260) * c * 0.03;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, c * 0.85);
  glow.addColorStop(0, 'rgba(255, 205, 92, 0.75)');
  glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(lx - c * 0.85, ly - c * 0.85, c * 1.7, c * 1.7);
  ctx.fillStyle = '#5b4326';
  roundRect(ctx, lx - c * 0.11, ly - c * 0.16, c * 0.22, c * 0.32, 4);
  ctx.fill();
  ctx.fillStyle = '#ffd166';
  roundRect(ctx, lx - c * 0.07, ly - c * 0.1, c * 0.14, c * 0.2, 3);
  ctx.fill();
  ctx.restore();
}

/** Compass arrow orbiting the keeper, labelled KEY or EXIT. */
function drawCompass(ctx, game, layout) {
  if (!game.compassOn || !game.compassTarget || game.state !== 'playing') return;
  const c = layout.cell;
  const px = layout.ox + game.player.x * c;
  const py = layout.oy + game.player.y * c;
  const angle = Math.atan2(game.compassTarget.y + 0.5 - game.player.y,
    game.compassTarget.x + 0.5 - game.player.x);
  const ax = px + Math.cos(angle) * c * 0.85;
  const ay = py + Math.sin(angle) * c * 0.85;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.moveTo(c * 0.26, 0); ctx.lineTo(-c * 0.16, -c * 0.15); ctx.lineTo(-c * 0.16, c * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = '800 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(10, 8, 20, 0.9)';
  const labelX = ax + Math.cos(angle) * c * 0.42;
  const labelY = ay + Math.sin(angle) * c * 0.42 + 4;
  ctx.strokeText(game.compassTarget.label, labelX, labelY);
  ctx.fillStyle = '#ffe08a';
  ctx.fillText(game.compassTarget.label, labelX, labelY);
}

function drawParticles(ctx, game, layout) {
  for (const p of game.particles) {
    const px = layout.ox + p.x * layout.cell;
    const py = layout.oy + p.y * layout.cell;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Top bar: level name, TIME, MOVES, KEYS, OIL and SCORE — timed and counted. */
function drawHud(ctx, game) {
  ctx.fillStyle = '#12162e';
  ctx.fillRect(0, 0, VIEW_W, 68);
  ctx.fillStyle = '#2c3560';
  ctx.fillRect(0, 68, VIEW_W, 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '900 27px "Trebuchet MS", sans-serif';
  ctx.fillText('LANTERN MAZE', 24, 44);
  ctx.fillStyle = '#aeb8e8';
  ctx.font = '700 19px "Trebuchet MS", sans-serif';
  ctx.fillText(`Level ${game.level} · ${game.levelName}`, 252, 43);

  hudStat(ctx, 520, 'TIME', formatTime(game.time));
  hudStat(ctx, 660, 'MOVES', String(game.moves));
  hudStat(ctx, 1090, 'SCORE', String(game.score));

  // Keys held, as filled and hollow diamonds.
  ctx.fillStyle = '#8b96c9';
  ctx.font = '800 14px "Trebuchet MS", sans-serif';
  ctx.fillText('KEYS', 790, 26);
  for (let i = 0; i < game.keysTotal; i++) {
    const cx = 802 + i * 30, cy = 46;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    if (i < game.keysHeld) { ctx.fillStyle = GOLD; ctx.fillRect(-8, -8, 16, 16); }
    else { ctx.strokeStyle = '#5b6699'; ctx.lineWidth = 2.4; ctx.strokeRect(-8, -8, 16, 16); }
    ctx.restore();
  }

  // Lantern oil bar; it turns red as the flame starves.
  ctx.fillStyle = '#8b96c9';
  ctx.font = '800 14px "Trebuchet MS", sans-serif';
  ctx.fillText('LANTERN OIL', 920, 26);
  ctx.fillStyle = '#232a4d';
  roundRect(ctx, 920, 34, 140, 16, 8);
  ctx.fill();
  const frac = Math.max(0, Math.min(1, game.oil / 100));
  ctx.fillStyle = frac > 0.3 ? '#ffb347' : '#e5484d';
  if (frac > 0) { roundRect(ctx, 922, 36, 136 * frac, 12, 6); ctx.fill(); }
}

function hudStat(ctx, x, label, value) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8b96c9';
  ctx.font = '800 14px "Trebuchet MS", sans-serif';
  ctx.fillText(label, x, 26);
  ctx.fillStyle = INK;
  ctx.font = '900 27px "Trebuchet MS", sans-serif';
  ctx.fillText(value, x, 56);
}

/** Right panel: parchment minimap, legend, controls and mouse buttons. */
function drawSidePanel(ctx, game, now) {
  ctx.fillStyle = '#12162e';
  roundRect(ctx, PANEL_X, 84, 312, 692, 14);
  ctx.fill();
  ctx.strokeStyle = '#2c3560';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '900 24px "Trebuchet MS", sans-serif';
  ctx.fillText('MAP', PANEL_X + 24, 122);
  ctx.fillStyle = '#aeb8e8';
  ctx.font = '700 16px "Trebuchet MS", sans-serif';
  ctx.fillText('fills as you explore', PANEL_X + 86, 122);
  const pct = Math.round(100 * game.exploredCount / Math.max(1, game.floorCount));
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAL;
  ctx.font = '900 22px "Trebuchet MS", sans-serif';
  ctx.fillText(`${pct}%`, PANEL_X + 288, 122);
  ctx.textAlign = 'left';

  drawMinimap(ctx, game, now);
  drawLegend(ctx, game);
  drawControls(ctx);
  drawButtons(ctx, game);
}

/**
 * The parchment map: only explored tiles are inked in, so the corridors
 * visibly grow as the keeper walks. The exit star is always marked.
 */
function drawMinimap(ctx, game, now) {
  const box = { x: PANEL_X + 24, y: 136, w: 264, h: 196 };
  ctx.fillStyle = '#e8d9b0';
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#b39b5e';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const cell = Math.min((box.w - 16) / game.cols, (box.h - 16) / game.rows);
  const ox = box.x + (box.w - cell * game.cols) / 2;
  const oy = box.y + (box.h - cell * game.rows) / 2;
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      if (!game.explored.has(y * game.cols + x)) continue;
      ctx.fillStyle = game.grid[y][x] === 1 ? '#8a744a' : '#f7efce';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.6, cell + 0.6);
    }
  }
  const dot = (tx, ty, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const mark of game.chalk) dot(mark.x, mark.y, '#7c5cbf', 2.6);
  for (const key of game.keys) {
    if (!key.taken && game.explored.has(key.y * game.cols + key.x)) dot(key.x, key.y, '#d97706', 4);
  }
  for (const shade of game.shades) {
    const sx = Math.floor(shade.x), sy = Math.floor(shade.y);
    if (game.explored.has(sy * game.cols + sx)) dot(sx, sy, '#5b21b6', 4);
  }
  // Exit star, always marked so the way out is worth finding.
  const ex = ox + (game.exit.x + 0.5) * cell;
  const ey = oy + (game.exit.y + 0.5) * cell;
  ctx.fillStyle = '#b45309';
  star(ctx, ex, ey, 8.5, 3.8);
  ctx.fill();
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // The keeper, pulsing.
  const px = ox + game.player.x * cell;
  const py = oy + game.player.y * cell;
  ctx.fillStyle = 'rgba(20, 125, 116, 0.35)';
  ctx.beginPath(); ctx.arc(px, py, 8 + Math.sin(now / 280) * 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0f766e';
  ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f7efce';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function star(ctx, cx, cy, outer, inner) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawLegend(ctx, game) {
  const rows = [
    ['#0f766e', 'You, the keeper'],
    ['#b45309', `Exit gate — needs ${game.keysTotal} keys`],
    ['#d97706', 'Brass key'],
    ['#5b21b6', 'Shade — drains your oil'],
    ['#7c5cbf', 'Chalk mark (Space)'],
  ];
  ctx.font = '700 16.5px "Trebuchet MS", sans-serif';
  rows.forEach(([color, label], i) => {
    const y = 362 + i * 27;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(PANEL_X + 36, y - 5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cdd6f4';
    ctx.fillText(label, PANEL_X + 52, y);
  });
}

function drawControls(ctx) {
  const lines = [
    ['WASD / Arrows', 'walk'],
    ['Click corridor', 'walk there'],
    ['Shift', 'dash (burns oil)'],
    ['Space / C', 'chalk / compass'],
    ['P · R · M', 'pause / restart / mute'],
  ];
  ctx.font = '700 15px "Trebuchet MS", sans-serif';
  lines.forEach(([key, action], i) => {
    const y = 516 + i * 25;
    ctx.fillStyle = GOLD;
    ctx.fillText(key, PANEL_X + 24, y);
    ctx.fillStyle = '#aeb8e8';
    ctx.fillText(action, PANEL_X + 146, y);
  });
}

function drawButtons(ctx, game) {
  const labels = {
    new: 'New Maze',
    pause: game.state === 'paused' ? 'Resume' : 'Pause',
    sound: game.muted ? 'Sound: Off' : 'Sound: On',
    compass: game.compassOn ? 'Compass: On' : 'Compass: Off',
  };
  ctx.font = '800 17px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const b of buttonRects()) {
    ctx.fillStyle = '#1d2450';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.strokeStyle = '#3d4a8a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillText(labels[b.id], b.x + b.w / 2, b.y + 28);
  }
  ctx.textAlign = 'left';
}

/** Short centred toast: "Key found!", "The gate needs 1 more key", … */
function drawToast(ctx, game, now) {
  if (!game.message || now > game.messageUntil) return;
  ctx.font = '900 26px "Trebuchet MS", sans-serif';
  const w = ctx.measureText(game.message).width + 44;
  const x = 472 - w / 2;
  ctx.fillStyle = 'rgba(13, 16, 36, 0.88)';
  roundRect(ctx, x, 96, w, 46, 12);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffe08a';
  ctx.textAlign = 'center';
  ctx.fillText(game.message, 472, 128);
  ctx.textAlign = 'left';
}

/** Title, win, lantern-out and paused overlays over the visible maze. */
function drawOverlay(ctx, game, now) {
  ctx.fillStyle = 'rgba(6, 8, 20, 0.55)';
  ctx.fillRect(24, 84, 896, 692);
  const panel = { x: 222, y: 168, w: 500, h: 452 };
  ctx.fillStyle = 'rgba(16, 20, 44, 0.96)';
  roundRect(ctx, panel.x, panel.y, panel.w, panel.h, 20);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.textAlign = 'center';

  if (game.state === 'title') {
    ctx.fillStyle = GOLD;
    ctx.font = '900 54px "Trebuchet MS", sans-serif';
    ctx.fillText('LANTERN MAZE', 472, 248);
    ctx.fillStyle = '#cdd6f4';
    ctx.font = '700 20px "Trebuchet MS", sans-serif';
    ctx.fillText('Find every brass key. Reach the golden gate.', 472, 286);
    ctx.fillText('Keep your lantern lit — the shades are hungry.', 472, 314);
    ctx.font = '700 18px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#aeb8e8';
    const lines = [
      'WASD / Arrows or click a corridor to walk',
      'Shift dashes but burns oil · Space drops chalk',
      'Your map fills in as you explore (right panel)',
      'Timed and counted: beat your best run',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 472, 366 + i * 32));
    drawCentreButton(ctx, '▶  Play');
  } else if (game.state === 'won') {
    ctx.fillStyle = GOLD;
    ctx.font = '900 46px "Trebuchet MS", sans-serif';
    ctx.fillText('THE GATE OPENS!', 472, 244);
    ctx.font = '900 44px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffe08a';
    ctx.fillText('★'.repeat(game.stars) + '☆'.repeat(3 - game.stars), 472, 300);
    ctx.fillStyle = '#cdd6f4';
    ctx.font = '800 22px "Trebuchet MS", sans-serif';
    const rows = [
      [`Time`, formatTime(game.time)],
      [`Moves`, String(game.moves)],
      [`Map explored`, `${Math.round(100 * game.exploredCount / Math.max(1, game.floorCount))}%`],
      [`Oil left`, `${Math.max(0, Math.round(game.oil))}%`],
      [`Score`, String(game.score)],
    ];
    rows.forEach(([label, value], i) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8b96c9';
      ctx.fillText(label, 332, 356 + i * 38);
      ctx.textAlign = 'right';
      ctx.fillStyle = INK;
      ctx.fillText(value, 612, 356 + i * 38);
    });
    ctx.textAlign = 'center';
    drawCentreButton(ctx, `Level ${game.level + 1}  ▶`);
  } else if (game.state === 'lost') {
    ctx.fillStyle = '#fda4af';
    ctx.font = '900 46px "Trebuchet MS", sans-serif';
    ctx.fillText('THE LANTERN DIES', 472, 256);
    ctx.fillStyle = '#cdd6f4';
    ctx.font = '700 20px "Trebuchet MS", sans-serif';
    ctx.fillText('Out of oil in the dark. The shades keep this maze…', 472, 302);
    ctx.fillText(`You explored ${Math.round(100 * game.exploredCount / Math.max(1, game.floorCount))}% ` +
      `in ${formatTime(game.time)} and ${game.moves} moves.`, 472, 336);
    ctx.fillText('Oil flasks hide in dead ends — worth the detour.', 472, 382);
    drawCentreButton(ctx, 'Try Again');
  } else if (game.state === 'paused') {
    ctx.fillStyle = INK;
    ctx.font = '900 46px "Trebuchet MS", sans-serif';
    ctx.fillText('PAUSED', 472, 330);
    ctx.fillStyle = '#aeb8e8';
    ctx.font = '700 20px "Trebuchet MS", sans-serif';
    ctx.fillText('Press P or click Resume to keep exploring.', 472, 374);
  }
  ctx.textAlign = 'left';
}

function drawCentreButton(ctx, label) {
  const b = centreButtonRect();
  ctx.fillStyle = '#b45309';
  roundRect(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, b.x + b.w / 2, b.y + 37);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
