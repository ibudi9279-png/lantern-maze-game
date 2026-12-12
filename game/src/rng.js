// Deterministic randomness for Lantern Maze: every maze, pickup and shade
// comes from one seeded stream, so a seed always rebuilds the same run and
// the screenshots can stage exact moments of real play.

/** mulberry32: a tiny fast seeded PRNG returning floats in [0, 1). */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, n) from the seeded stream. */
export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

/** A shuffled copy of `items`, using the seeded stream. */
export function shuffled(rng, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Stable 0..1 hash of a tile coordinate. Rendering uses it for stone and
 * moss variation so the walls never shimmer between frames.
 */
export function tileHash(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 7, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
