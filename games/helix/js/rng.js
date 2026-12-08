// Seeded randomness for HELIX DRIFT: Mulberry32 plus a coordinate hash. A fixed seed
// always rebuilds the same sector, so a survey replays exactly. No Math.random here —
// every random draw flows through the seeded generator or the coordinate hash.

/** Build a generator from a seed. The returned object carries the draw methods. */
function createRng(seed) {
  let a = seed | 0;
  // Mulberry32 core: advance the state, then mix it into a float in [0, 1).
  function next() {
    a = (a + 0x6d2b79f5) | 0;
    const mixed = Math.imul(a ^ (a >>> 15), 1 | a);
    const folded = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((folded ^ (folded >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max]. */
    int(min, max) {
      return Math.floor(range(min, max + 1));
    },
    /** Pick one element of an array. */
    pick(array) {
      return array[Math.floor(next() * array.length)];
    },
  };
}

/**
 * Deterministic hash of two integer coordinates into [0, 1). Same inputs, same output,
 * no RNG state — per-sector details (star twinkle, speckle) that must not depend on
 * call order.
 */
function hash2(x, y) {
  const mixed = (x * 374761393 + y * 668265263) | 0;
  const folded = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  const out = folded ^ (folded >>> 16);
  return (out >>> 0) / 4294967296;
}
