// THE SILT LANTERN — seeded rain layer.
//
// Rain is decoration with a contract: the same seed and the same tick count
// always produce the same streaks, so a screenshot staged today renders
// pixel-identical tomorrow, and undo can restore the exact frame the player
// saw before the undone action. The whole PRNG state is one 32-bit integer,
// which is what makes it cheap to snapshot.

/**
 * Advance a mulberry32 generator held in a plain state object.
 * The state object is mutated; callers snapshot it by copying `a`.
 * Returns a float in [0, 1).
 */
export function rainNext(rs) {
  rs.a = (rs.a + 0x6d2b79f5) | 0;
  let t = rs.a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Fresh rain state for a seed. Seed 1 is the game's pinned weather. */
export function createRain(seed) {
  return { a: seed | 0, tick: 0 };
}

/** Deep-copy a rain state so a snapshot can restore it later. */
export function cloneRain(rs) {
  return { a: rs.a | 0, tick: rs.tick | 0 };
}

/**
 * The first `n` outputs of a seed, computed on a throwaway state.
 * The determinism log pins these numbers; if they ever change, the
 * weather changed and every staged screenshot must be re-taken.
 */
export function pinnedOutputs(seed, n) {
  const rs = createRain(seed);
  const out = [];
  for (let i = 0; i < n; i++) out.push(rainNext(rs));
  return out;
}

/**
 * One frame of rain: `count` streaks across a `w` x `h` stage.
 * Each streak is {x, y, len, slant, alpha}. Drawing is the caller's job;
 * this function only decides where the drops are, deterministically.
 * Calling it twice from the same state returns the same streaks and
 * leaves the state advanced by exactly one frame.
 */
export function rainFrame(rs, count, w, h) {
  const streaks = [];
  for (let i = 0; i < count; i++) {
    const x = rainNext(rs) * w;
    const y = rainNext(rs) * h;
    const len = 14 + rainNext(rs) * 22;
    const slant = 2 + rainNext(rs) * 3;
    const alpha = 0.18 + rainNext(rs) * 0.3;
    streaks.push({ x, y, len, slant, alpha });
  }
  rs.tick += 1;
  return streaks;
}

/**
 * Advance the rain `ticks` frames without keeping the streaks.
 * Screenshot staging uses this to land on a fixed, named frame of weather.
 */
export function rainAdvance(rs, ticks, count, w, h) {
  let frame = [];
  for (let i = 0; i < ticks; i++) frame = rainFrame(rs, count, w, h);
  return frame;
}
