// state.js — DOVETAIL run state: one bench of five bridges, two chains
// growing toward each other inside the rail, and the score.
//
// A bridge keeps two chains: the left chain grows rightward from the Left
// Anchor, the right chain grows leftward from the Right Anchor (the right
// chain's first element is the anchor). The full bridge, in display order,
// is the left chain followed by the reversed right chain. The bridge closes
// when a just-locked word dovetails into the far end — a DOUBLE-LOCK when
// that word joins both neighbours at once — or when the player types the far
// anchor itself.
import { CURATED, generatePuzzle, starsFor } from "./puzzles.js";
import {
  dovetailOverlap, jointGrade, lockScore,
  DOUBLE_LOCK_BONUS, railLength, MIN_JOINT,
} from "./joinery.js";
import { isWord, cleanWord } from "./lexicon.js";
import { solveShortestBridge, hintNext } from "./solver.js";

export const STAR_BONUS = [0, 50, 100, 150];
export const HINT_COST = 50;

// Rank a run earns from its total stars (at most 15).
export function craftRank(stars) {
  if (stars >= 14) {
    return "MASTER JOINER";
  }
  if (stars >= 11) {
    return "JOURNEYMAN";
  }
  if (stars >= 7) {
    return "APPRENTICE";
  }
  return "NOVICE CUTTER";
}

// Fresh bridge state for a single puzzle.
export function createBridge(puzzle) {
  return {
    puzzle: puzzle,
    leftChain: [puzzle.left],
    rightChain: [puzzle.right],
    side: "left",
    candidate: "",
    message: "",
    messageKind: "",
    feedback: "",
    hintUsed: false,
    done: false,
    doubleLock: false,
    points: 0,
    result: null,
  };
}

// A run: five puzzles (curated, or seeded for replay benches).
export function createRun(puzzles = CURATED) {
  return {
    puzzles: puzzles,
    bridgeIndex: 0,
    bridge: createBridge(puzzles[0]),
    totalScore: 0,
    totalStars: 0,
    results: [],
    screen: "howto",
    soundOn: true,
  };
}

// Words of the full bridge in display order (left anchor first).
export function fullChain(br) {
  const reversed = [...br.rightChain].reverse();
  return [...br.leftChain, ...reversed];
}

// Overlaps between consecutive words of the full chain.
export function fullOverlaps(br) {
  const chain = fullChain(br);
  const joints = [];
  let i = 1;
  while (i < chain.length) {
    joints.push(dovetailOverlap(chain[i - 1], chain[i]));
    i += 1;
  }
  return joints;
}

// Rail slots a single chain spends, in display order.
export function chainSlots(chain) {
  const joints = [];
  let i = 1;
  while (i < chain.length) {
    joints.push(dovetailOverlap(chain[i - 1], chain[i]));
    i += 1;
  }
  return railLength(chain, joints);
}

// Rail slots the two chains currently occupy (disjoint until the bridge closes).
export function usedSlots(br) {
  if (br.done && br.result) {
    return br.result.slots;
  }
  const rightReversed = [...br.rightChain].reverse();
  return chainSlots(br.leftChain) + chainSlots(rightReversed);
}

// The word at the end the player is currently building from.
export function activeEnd(br) {
  const lastLeft = br.leftChain[br.leftChain.length - 1];
  const lastRight = br.rightChain[br.rightChain.length - 1];
  if (br.side === "left") {
    return lastLeft;
  }
  return lastRight;
}

// The word at the far end (the one the player is building toward).
export function farEnd(br) {
  const lastLeft = br.leftChain[br.leftChain.length - 1];
  const lastRight = br.rightChain[br.rightChain.length - 1];
  if (br.side === "left") {
    return lastRight;
  }
  return lastLeft;
}

// Every word already in the bridge (anchors plus links).
export function usedWords(br) {
  return new Set([...br.leftChain, ...br.rightChain]);
}

// Preview what locking `word` (already cleaned) would do on the active side.
// Returns {ok, reason, k, points, doubleLock, closes, slotsAfter} on success,
// or {ok:false, reason} when the lock is illegal.
export function previewLock(br, word) {
  const end = activeEnd(br);
  const far = farEnd(br);
  const taken = usedWords(br);
  if (word.length < 3) {
    return { ok: false, reason: "Type at least 3 letters." };
  }
  if (!isWord(word)) {
    return { ok: false, reason: word + " is not in the word list." };
  }
  if (word === end) {
    return { ok: false, reason: word + " is already the chain end." };
  }
  const slotsNow = usedSlots(br);
  // Typing the far anchor itself closes the bridge with no new link word —
  // but only when the far side has no links yet (otherwise it is already used).
  const farAnchor = br.side === "left" ? br.puzzle.right : br.puzzle.left;
  if (word === farAnchor && word === far) {
    let k;
    if (br.side === "left") {
      k = dovetailOverlap(end, word);
    } else {
      k = dovetailOverlap(word, end);
    }
    if (k < MIN_JOINT) {
      return { ok: false, reason: word + " doesn't dovetail onto " + end + " — it needs 2+ shared letters." };
    }
    // v1.4 (Audit #4): the close pays the advertised joint points. The
    // how-to example promises CROWN + OWNER = "3-LETTER MASTER JOINT ·
    // saves 3 rail slots · ×3 points", but the anchor close used to bank
    // 0 joint points (only the star bonus) — B1 scored +150 instead of
    // +125 joint + 150 star. A middle-word close always paid lockScore,
    // so the anchor close must too: same joint, same points.
    const points = lockScore(word, k);
    return { ok: true, k: k, points: points, doubleLock: false, closes: true, slotsAfter: slotsNow - k, overRail: false };
  }
  if (taken.has(word)) {
    return { ok: false, reason: word + " is already in the chain." };
  }
  if (br.side === "left") {
    const k = dovetailOverlap(end, word);
    if (k < MIN_JOINT) {
      return { ok: false, reason: word + " must start with the last 2+ letters of " + end + " — try " + end.slice(-2) + "…" };
    }
    const farK = dovetailOverlap(word, far);
    const closes = farK >= MIN_JOINT;
    const slotsAfter = slotsNow + word.length - k - (closes ? farK : 0);
    return {
      ok: true, k: k, points: lockScore(word, k), doubleLock: closes, closes: closes,
      slotsAfter: slotsAfter, overRail: slotsAfter > br.puzzle.rail,
    };
  }
  // Right side: the candidate must END with the start of the right end's head.
  const k = dovetailOverlap(word, end);
  if (k < MIN_JOINT) {
    return { ok: false, reason: word + " must end with the first 2+ letters of " + end + " — try …" + end.slice(0, 2) };
  }
  const farK = dovetailOverlap(far, word);
  const closes = farK >= MIN_JOINT;
  const slotsAfter = slotsNow + word.length - k - (closes ? farK : 0);
  return {
    ok: true, k: k, points: lockScore(word, k), doubleLock: closes, closes: closes,
    slotsAfter: slotsAfter, overRail: slotsAfter > br.puzzle.rail,
  };
}

// Lock the current candidate. Returns an event object the renderer and audio
// can react to: {type:"locked"|"rejected"|"bridgeDone", ...}.
export function lockCandidate(game) {
  const br = game.bridge;
  if (br.done) {
    return { type: "ignored" };
  }
  const word = cleanWord(br.candidate);
  const peek = previewLock(br, word);
  if (!peek.ok) {
    br.message = peek.reason;
    br.messageKind = "bad";
    return { type: "rejected", reason: peek.reason };
  }
  if (peek.overRail) {
    const over = peek.slotsAfter - br.puzzle.rail;
    br.message = word + " fits the joint but the bridge would run " + over + " slot(s) past the rail — find a deeper overlap.";
    br.messageKind = "bad";
    return { type: "rejected", reason: "over-rail" };
  }
  const mark = jointGrade(peek.k);
  let pts = peek.points;
  const fx = [];
  const lastEnd = activeEnd(br);
  if (word === farEnd(br)) {
    // Typed the far anchor itself: the bridge closes with no new link word.
    br.done = true;
    br.doubleLock = false;
  } else if (br.side === "left") {
    br.leftChain.push(word);
    if (peek.doubleLock) {
      pts += DOUBLE_LOCK_BONUS;
      br.doubleLock = true;
      fx.push("doubleLock");
    }
    if (peek.closes) {
      br.done = true;
    }
  } else {
    br.rightChain.push(word);
    if (peek.doubleLock) {
      pts += DOUBLE_LOCK_BONUS;
      br.doubleLock = true;
      fx.push("doubleLock");
    }
    if (peek.closes) {
      br.done = true;
    }
  }
  br.candidate = "";
  if (br.done) {
    const chain = fullChain(br);
    const joints = fullOverlaps(br);
    const slots = railLength(chain, joints);
    const stars = starsFor(br.puzzle, slots);
    // Banked lock points + this lock's points (incl. double-lock) + star bonus.
    pts = br.points + pts + STAR_BONUS[stars];
    const outcome = { slots: slots, stars: stars, points: pts, chain: chain, overlaps: joints, doubleLock: br.doubleLock, hintUsed: br.hintUsed };
    br.result = outcome;
    game.totalScore += pts;
    game.totalStars += stars;
    game.results.push(outcome);
    br.feedback = mark.name + " ×" + mark.mult + " — " + chain.join(" → ");
    if (br.doubleLock) {
      br.message = "DOUBLE-LOCK! " + word + " joins both ends at once. +" + DOUBLE_LOCK_BONUS;
    } else {
      br.message = "Bridge closed in " + slots + " slots — Par " + br.puzzle.par + ".";
    }
    br.messageKind = "good";
    game.screen = "bridgeDone";
    return { type: "bridgeDone", result: outcome, events: fx };
  }
  br.feedback = word + " locked — " + mark.name + " ×" + mark.mult + ", +" + pts + " pts.";
  br.message = word + " dovetails " + peek.k + " letters onto " + lastEnd + " — " + mark.blurb + ".";
  br.messageKind = "good";
  br.points += pts;
  return { type: "locked", points: pts, grade: mark, events: fx };
}

// Recompute banked lock points from the chains (after an undo).
function recomputePoints(br) {
  let pts = 0;
  const left = br.leftChain;
  let i = 1;
  while (i < left.length) {
    pts += lockScore(left[i], dovetailOverlap(left[i - 1], left[i]));
    i += 1;
  }
  const right = [...br.rightChain].reverse();
  let j = 1;
  while (j < right.length) {
    pts += lockScore(right[j - 1], dovetailOverlap(right[j - 1], right[j]));
    j += 1;
  }
  br.points = pts;
}

// Undo the last link word on either side (anchors never undo).
export function undo(game) {
  const br = game.bridge;
  if (br.done) {
    return false;
  }
  if (br.candidate) {
    br.candidate = br.candidate.slice(0, -1);
    br.message = "";
    return true;
  }
  const chainTotal = br.leftChain.length + br.rightChain.length;
  if (chainTotal <= 2) {
    return false;
  }
  // Undo from the side with the most recent link: prefer the active side.
  const lLinks = br.leftChain.length - 1;
  const rLinks = br.rightChain.length - 1;
  let lifted;
  if (br.side === "left" && lLinks > 0) {
    lifted = br.leftChain.pop();
  } else if (br.side === "right" && rLinks > 0) {
    lifted = br.rightChain.pop();
  } else if (lLinks > 0) {
    lifted = br.leftChain.pop();
  } else {
    lifted = br.rightChain.pop();
  }
  recomputePoints(br);
  br.message = lifted + " lifted off the bench.";
  br.messageKind = "";
  br.feedback = "";
  return true;
}

// Undo back to a word: lift the word at `idx` in the full chain (and anything
// built on top of it) off the bench. Anchors never lift. Clicking a brass
// joint lifts the word that introduced that joint.
export function undoToWord(game, idx) {
  const br = game.bridge;
  if (br.done) {
    return false;
  }
  const chain = fullChain(br);
  if (idx < 0 || idx >= chain.length) {
    return false;
  }
  const word = chain[idx];
  if (word === br.puzzle.left || word === br.puzzle.right) {
    return false;
  }
  const nLeft = br.leftChain.length;
  if (idx < nLeft) {
    br.leftChain = br.leftChain.slice(0, idx);
  } else {
    const rIdx = chain.length - 1 - idx;
    br.rightChain = br.rightChain.slice(0, rIdx);
  }
  br.candidate = "";
  recomputePoints(br);
  br.message = word + " lifted off the bench.";
  br.messageKind = "";
  br.feedback = "";
  return true;
}

// Flip which end the player builds from.
export function flipSide(game) {
  const br = game.bridge;
  if (br.done) {
    return;
  }
  if (br.side === "left") {
    br.side = "right";
  } else {
    br.side = "left";
  }
  br.candidate = "";
  if (br.side === "left") {
    br.message = "Building from the Left Anchor.";
  } else {
    br.message = "Building from the Right Anchor — new words must END with its first letters.";
  }
  br.messageKind = "";
}

// Spend 50 points for the next word on the cheapest bridge from the active end.
export function useHint(game) {
  const br = game.bridge;
  if (br.done) {
    return null;
  }
  const from = activeEnd(br);
  const far = farEnd(br);
  // Slots the far side already spends, so the hint's bridge must fit the rest.
  let farSeg;
  if (br.side === "left") {
    farSeg = chainSlots([...br.rightChain].reverse());
  } else {
    farSeg = chainSlots(br.leftChain);
  }
  const allowance = br.puzzle.rail - farSeg + far.length;
  let clue = null;
  if (br.side === "left") {
    clue = hintNext(from, far, allowance);
  } else {
    const answer = solveShortestBridge(br.puzzle.left, from, allowance);
    if (answer && answer.words.length >= 2) {
      const pick = answer.words[answer.words.length - 2];
      clue = { word: pick, k: dovetailOverlap(pick, from), slots: answer.slots };
    }
  }
  if (!clue) {
    br.message = "No hint — this end is stuck. Try the other side (Tab).";
    br.messageKind = "bad";
    return null;
  }
  game.totalScore = Math.max(0, game.totalScore - HINT_COST);
  br.hintUsed = true;
  br.message = "Hint (−" + HINT_COST + " pts): try " + clue.word + " — " + clue.k + "-letter joint.";
  br.messageKind = "good";
  return clue;
}

// Advance to the next bridge, or open the ledger when the run is done.
export function nextBridge(game) {
  if (game.bridgeIndex + 1 >= game.puzzles.length) {
    game.screen = "ledger";
    return false;
  }
  game.bridgeIndex += 1;
  game.bridge = createBridge(game.puzzles[game.bridgeIndex]);
  game.screen = "play";
  return true;
}

// Slots the run saved against the rails in total (ledger stat).
// This is the UNUSED rail slack: rail - slots left over after Par
// (3+2+2+2+2 = 11 on an optimal bench). It is NOT the dovetail saving
// the how-to example defines — see totalOverlapSaved.
export function totalSlotsSaved(game) {
  let total = 0;
  let i = 0;
  while (i < game.results.length) {
    total += game.puzzles[i].rail - game.results[i].slots;
    i += 1;
  }
  return total;
}

// Fused overlap letters the run saved by dovetailing (ledger stat).
// This is the number the how-to example defines: CROWN + OWNER shares
// 3 letters, so it "saves 3 rail slots" (3+7+6+12+10 = 38 on an optimal
// bench). v1.4 (Audit #4): the ledger used to print totalSlotsSaved
// (11, the rail slack) under the label "SLOTS SAVED", contradicting the
// how-to's definition of a saved slot. Both numbers are now shown.
export function totalOverlapSaved(game) {
  let total = 0;
  let i = 0;
  while (i < game.results.length) {
    const joints = game.results[i].overlaps;
    total += joints.reduce((sum, k) => sum + k, 0);
    i += 1;
  }
  return total;
}
