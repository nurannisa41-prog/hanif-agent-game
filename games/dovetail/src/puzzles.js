// puzzles.js — the 5 curated DOVETAIL bridges for a run, plus the
// deterministic seeded generator for replay benches. Every curated bridge was
// verified with the solver (solveShortestBridge): Par is the true fewest rail
// slots, and a second, different bridge exists within 3 slots, so no puzzle
// is a forced line.
//
// Rail budget is always Par + 2: an optimal bridge earns 3 stars, Par + 1
// earns 2, anything that fits the rail earns 1.
import { solveShortestBridge, hasSecondPath } from './solver.js';
import { railLength } from './joinery.js';

// A puzzle: fixed Left/Right Anchors, a rail budget in slots, and the Par the
// solver proved. `solution` is one optimal bridge (shown in hints / ledger).
export const CURATED = [
  {
    id: 1,
    name: 'First Cut',
    left: 'CROWN',
    right: 'OWNER',
    rail: 10,
    par: 7,
    parLinks: 0,
    solution: ['CROWN', 'OWNER'],
    tip: 'OWNER dovetails straight onto CROWN — the shared OWN is one joint.',
  },
  {
    id: 2,
    name: 'River Stone',
    left: 'STONE',
    right: 'SEAL',
    rail: 14,
    par: 12,
    parLinks: 2,
    solution: ['STONE', 'NEVER', 'VERSE', 'SEAL'],
    tip: 'NEVER hides a 3-letter Master Joint into VERSE.',
  },
  {
    id: 3,
    name: 'Rose Garden',
    left: 'ROSE',
    right: 'CHOSEN',
    rail: 13,
    par: 11,
    parLinks: 2,
    solution: ['ROSE', 'SEA', 'EACH', 'CHOSEN'],
    tip: 'SEA opens the bridge — EACH then double-locks into CHOSEN.',
  },
  {
    id: 4,
    name: 'Pressing Plant',
    left: 'ALBUM',
    right: 'REBELS',
    rail: 20,
    par: 18,
    parLinks: 3,
    solution: ['ALBUM', 'BUMPER', 'PERCENT', 'CENTRE', 'REBELS'],
    tip: 'PERCENT → CENTRE is a 4-letter Flush Joint — worth ×5.',
  },
  {
    id: 5,
    name: 'About Face',
    left: 'ABOUT',
    right: 'TIPPED',
    rail: 19,
    par: 17,
    parLinks: 3,
    solution: ['ABOUT', 'OUTCOME', 'MEANT', 'ANTI', 'TIPPED'],
    tip: 'OUTCOME opens with a 3-letter Master Joint off ABOUT.',
  },
];

// Stars for finishing a bridge in `slots` rail slots.
export function starsFor(puzzle, slots) {
  if (slots <= puzzle.par) return 3;
  if (slots <= puzzle.par + 1) return 2;
  if (slots <= puzzle.rail) return 1;
  return 0;
}

// Verify a curated puzzle against the solver (used by the Node tests).
export function verifyPuzzle(puzzle) {
  const anchorSpan = puzzle.left.length + puzzle.right.length;
  if (anchorSpan > puzzle.rail) {
    return { ok: false, why: 'anchors (' + puzzle.left.length + '+' + puzzle.right.length + ' slots) don\'t fit the ' + puzzle.rail + '-slot rail disjointly' };
  }
  const sol = solveShortestBridge(puzzle.left, puzzle.right, puzzle.rail);
  if (sol === null) return { ok: false, why: 'no bridge fits the rail' };
  if (sol.slots !== puzzle.par) {
    return { ok: false, why: 'Par is ' + sol.slots + ', not ' + puzzle.par };
  }
  if (sol.links !== puzzle.parLinks) {
    return { ok: false, why: 'Par links ' + sol.links + ', not ' + puzzle.parLinks };
  }
  const claimedOverlaps = puzzle.solution.slice(1).map((w, i) => {
    const a = puzzle.solution[i];
    let k = 0;
    const top = Math.min(a.length, w.length) - 1;
    for (let n = top; n >= 2; n -= 1) {
      if (a.slice(-n) === w.slice(0, n)) { k = n; break; }
    }
    return k;
  });
  const claimed = railLength(puzzle.solution, claimedOverlaps);
  if (claimed !== puzzle.par) {
    return { ok: false, why: 'listed solution spends ' + claimed + ' slots, not Par ' + puzzle.par };
  }
  if (!hasSecondPath(puzzle.left, puzzle.right, sol)) {
    return { ok: false, why: 'no second bridge within 3 slots — forced line' };
  }
  return { ok: true, slots: sol.slots, links: sol.links, words: sol.words };
}

// ---------------------------------------------------------------------------
// Seeded generation: replay benches from a seed, same puzzle every time.
// ---------------------------------------------------------------------------

// Deterministic PRNG (mulberry32).
export function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Everyday concrete words the generator may use as anchors.
export const ANCHOR_POOL = (
  'STONE SEAL RIVER WATER CLOUD RAIN SNOW WIND FIRE WOOD ROCK SAND GOLD SILVER IRON ' +
  'STEEL BRASS GLASS PAPER CHAIR TABLE HOUSE HORSE SHEEP WHEAT CORN BREAD MILK HONEY ' +
  'APPLE PEACH GRAPE LEMON MELON CHERRY PLUM PEAR MOON STAR SUN SKY SEA OCEAN LAKE ' +
  'POND HILL CLIFF CAVE DUNE MEADOW FOREST GARDEN ROSE TULIP DAISY LILY OAK PINE ' +
  'MAPLE CEDAR WILLOW BIRCH KING QUEEN PRINCE DUKE KNIGHT GUARD SWORD SHIELD ARMOR ' +
  'HELMET JEWEL THRONE CASTLE TOWER KEEP GATE WALL MOAT ROAD PATH TRAIL LANE STREET ' +
  'MUSIC SONG DANCE DRUM FLUTE HORN BELL CHIME CHOIR POEM STORY NOVEL FABLE MYTH ' +
  'CRAFT SMITH FORGE ANVIL HAMMER NAIL SCREW PLANK BOARD BENCH TRADE SKILL ' +
  'DOVETAIL JOINT LOCK KEY CHAIN LINK RAIL BEAM POST PLATE BOLT WINTER SUMMER ' +
  'SPRING AUTUMN FROST FLAME EMBER ASH SMOKE STEAM MIST FOG HEART MIND SOUL BODY ' +
  'HAND FOOT HEAD FACE HAIR EYES EARS NOSE LIPS NECK BACK HAPPY BRAVE CALM KIND ' +
  'WARM COOL SOFT HARD FAST SLOW HIGH LOW DEEP WIDE LONG SHORT NORTH SOUTH EAST WEST'
).split(' ');

// Generate one bridge puzzle from `seed`. Deterministic: the same seed always
// returns the same puzzle (or null when the seed yields nothing playable).
export function generatePuzzle(seed) {
  const rand = mulberry32(seed);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const left = ANCHOR_POOL[Math.floor(rand() * ANCHOR_POOL.length)];
    const right = ANCHOR_POOL[Math.floor(rand() * ANCHOR_POOL.length)];
    if (left === right) continue;
    const sol = solveShortestBridge(left, right, 22);
    if (!sol || sol.links < 1 || sol.links > 3) continue;
    if (sol.slots > 20) continue;
    if (left.length + right.length > sol.slots + 2) continue; // anchors must sit disjointly
    const allMidLength = sol.words.every((w) => w.length >= 4 && w.length <= 7);
    if (!allMidLength) continue;
    if (!hasSecondPath(left, right, sol)) continue;
    return {
      id: 1000 + seed,
      left,
      right,
      rail: sol.slots + 2,
      par: sol.slots,
      parLinks: sol.links,
      name: 'Seeded Bench',
      solution: sol.words,
      seed,
      tip: sol.words[1] + ' opens the bridge.',
    };
  }
  return null;
}
