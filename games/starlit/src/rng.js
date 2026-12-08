// rng.js — the one source of randomness in STARLIT SURVEY. Every random choice in the
// game (galaxy layout, planet art, names, sparkle) draws from a seeded mulberry32
// stream, so a seed plus a list of inputs always replays to the same expedition.
// Nothing in this game calls Math.random, Date.now or performance.now.

/** mulberry32: a tiny fast seeded PRNG. Returns a function giving floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash a string seed ("starlit-7") to a uint32, for ?seed= handling. */
export function hashSeed(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A named sub-stream: rngFor(seed, "planet:4") is independent of call order elsewhere. */
export function rngFor(seed, label) {
  return mulberry32((seed ^ hashSeed(label)) >>> 0);
}

/** Float in [min, max) from a stream. */
export function rngRange(rng, min, max) {
  return min + rng() * (max - min);
}

/** Integer in [min, max] inclusive from a stream. */
export function rngInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of a non-empty array from a stream. */
export function rngPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Deterministic 0..1 sparkle for render-side particles: hash of (a, b, c). */
export function sparkle(a, b, c) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
