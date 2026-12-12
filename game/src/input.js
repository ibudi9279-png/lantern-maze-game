// Keyboard and mouse for Lantern Maze. WASD / arrows walk, Shift dashes,
// Space drops a chalk mark, C toggles the compass, P pauses, R restarts the
// maze, M mutes, Enter starts or advances. The mouse clicks HUD buttons and
// click-to-walk: click any corridor and the keeper paths there on foot.

const KEY_DIRS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export class Input {
  constructor(canvas, game) {
    this.held = new Set();
    this.dash = false;
    canvas.addEventListener('keydown', (e) => this.onKeyDown(e, game));
    canvas.addEventListener('keyup', (e) => this.onKeyUp(e));
    canvas.addEventListener('pointerdown', (e) => this.onPointer(e, canvas, game));
    window.addEventListener('blur', () => { this.held.clear(); this.dash = false; });
  }

  onKeyDown(e, game) {
    if (KEY_DIRS[e.code] || e.code === 'Space') e.preventDefault();
    game.sound.wake();
    if (e.repeat) return;
    if (KEY_DIRS[e.code]) { this.held.add(e.code); game.cancelPath(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dash = true;
    if (e.code === 'Space') game.dropChalk();
    if (e.code === 'KeyC') game.toggleCompass();
    if (e.code === 'KeyP' || e.code === 'Escape') game.togglePause();
    if (e.code === 'KeyR') game.restartLevel();
    if (e.code === 'KeyM') game.toggleMute();
    if (e.code === 'Enter') game.confirm();
  }

  onKeyUp(e) {
    this.held.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dash = false;
  }

  onPointer(e, canvas, game) {
    canvas.focus();
    game.sound.wake();
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * canvas.width / rect.width;
    const y = (e.clientY - rect.top) * canvas.height / rect.height;
    game.clickAt(x, y);
  }

  /** Current walk direction from held keys, normalised, or [0, 0]. */
  direction() {
    let dx = 0, dy = 0;
    for (const code of this.held) {
      const d = KEY_DIRS[code];
      if (d) { dx += d[0]; dy += d[1]; }
    }
    const len = Math.hypot(dx, dy);
    return len > 0 ? [dx / len, dy / len] : [0, 0];
  }
}
