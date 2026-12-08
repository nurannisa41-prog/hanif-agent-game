// joinery.js — how two words dovetail into one another.
//
// A word joins the one before it when the tail of the first spells the head
// of the second for at least two letters: STONE + NERVE share "NE", and
// CROWN + OWNER share "OWN". The shared letters are drawn a single time, as
// brass dovetail teeth, and the chain only spends rail slots on the letters
// that stick out past the joint.
//
// Scoring twist: deeper joints squeeze the chain shorter and pay more — a
// two-letter dovetail pays x2, a three-letter master joint x3, a four-or-more
// letter flush joint x5. A word that locks into both neighbours at once is a
// DOUBLE-LOCK and earns a flat +100 on top.

// Smallest shared run that counts as a joint.
export const MIN_JOINT = 2;
// Largest joint size the grader names by grade (4 and up is a Flush Joint).
export const MAX_NAMED_JOINT = 4;

// Longest dovetail from `head` into `tail`: the biggest k >= 2 where the last
// k letters of `head` equal the first k letters of `tail`. A word can never
// be swallowed whole, so k stays shorter than both words. Returns 0 when the
// two words do not dovetail at all.
export function dovetailOverlap(head, tail) {
  const ceiling = Math.min(head.length, tail.length) - 1;
  for (let k = ceiling; k >= MIN_JOINT; k -= 1) {
    if (head.slice(-k) === tail.slice(0, k)) return k;
  }
  return 0;
}

// Does `tail` dovetail onto the end of `head` at all?
export function canDovetail(head, tail) {
  return dovetailOverlap(head, tail) >= MIN_JOINT;
}

// Grade a joint of `k` shared letters.
// Returns {k, name, mult, blurb}.
export function jointGrade(k) {
  if (k >= 4) return { k, name: 'FLUSH JOINT', mult: 5, blurb: '4+ letters flush — ×5' };
  if (k === 3) return { k, name: 'MASTER JOINT', mult: 3, blurb: '3 letters shared — ×3' };
  return { k, name: 'DOVETAIL', mult: 2, blurb: '2 letters shared — ×2' };
}

// Points for locking `word` onto a chain with a `k`-letter joint.
export function lockScore(word, k) {
  return word.length * 10 + jointGrade(k).mult * 25;
}

// Flat bonus for a word that locks into both neighbours at once.
export const DOUBLE_LOCK_BONUS = 100;

// Rail slots a chain of words spends: the first word in full, then each
// following word minus its overlap with the word before it.
// `words` is the chain in order; `overlaps` holds the overlap between
// words[i-1] and words[i] for i >= 1.
export function railLength(words, overlaps) {
  let spent = 0;
  for (let i = 0; i < words.length; i += 1) {
    spent += words[i].length - (i === 0 ? 0 : overlaps[i - 1]);
  }
  return spent;
}

// Overlaps for a whole chain, in order.
export function chainOverlaps(words) {
  const joints = [];
  for (let i = 1; i < words.length; i += 1) {
    joints.push(dovetailOverlap(words[i - 1], words[i]));
  }
  return joints;
}

// Is `mid` a double-lock between `left` and `right` — dovetailing into both?
// Returns {intoLeft, intoRight}, the two joint sizes, or null.
export function doubleLock(left, mid, right) {
  const intoLeft = dovetailOverlap(left, mid);
  if (intoLeft < MIN_JOINT) return null;
  const intoRight = dovetailOverlap(mid, right);
  if (intoRight < MIN_JOINT) return null;
  return { intoLeft, intoRight };
}

// Why a candidate word is rejected, for the on-screen callout. Returns null
// when the word is a legal lock onto `tail`.
export function rejectReason(candidate, tail, used) {
  if (candidate.length < 3) return 'Too short — words are 3–8 letters.';
  if (candidate.length > 8) return 'Too long — words are 3–8 letters.';
  if (used.has(candidate)) return candidate + ' is already in the chain.';
  const k = dovetailOverlap(tail, candidate);
  if (k < MIN_JOINT) {
    return candidate + ' must start with the last 2+ letters of ' + tail + ' — try ' + tail.slice(-2) + '…';
  }
  return null;
}
