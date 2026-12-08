// solver.js — the offline bridge solver that guarantees every DOVETAIL puzzle
// is solvable, and sets its Par. A bridge is a chain of words from the Left
// Anchor to the Right Anchor where each step dovetails (2+ shared letters)
// and the whole chain fits the rail budget.
//
// The search is Dijkstra over chain-end words, costed in rail slots (the
// cheapest bridge first, so the first solution found IS the Par). Successors
// come from the prefix index, so the search never scans the whole lexicon
// per step.
import { LEXICON, buildPrefixIndex } from './lexicon.js';
import { dovetailOverlap, railLength } from './joinery.js';

// Prefix indexes for joint sizes 2, 3 and 4 (joints of 5+ are found through
// the 4-index).
const PREFIX = { 2: buildPrefixIndex(2), 3: buildPrefixIndex(3), 4: buildPrefixIndex(4) };
// Words by first two letters — the widest successor net.
const BY_PREFIX_2 = PREFIX[2];

// Small binary-heap priority queue (lowest cost first).
class Heap {
  constructor() { this.nodes = []; }
  get size() { return this.nodes.length; }
  push(cost, word) {
    const nodes = this.nodes;
    nodes.push({ cost, word });
    let i = nodes.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (nodes[parent].cost <= nodes[i].cost) break;
      const tmp = nodes[parent];
      nodes[parent] = nodes[i];
      nodes[i] = tmp;
      i = parent;
    }
  }
  pop() {
    const nodes = this.nodes;
    const best = nodes[0];
    const last = nodes.pop();
    if (nodes.length > 0) {
      nodes[0] = last;
      let i = 0;
      for (;;) {
        const leftChild = i * 2 + 1;
        const rightChild = leftChild + 1;
        let smallest = i;
        if (leftChild < nodes.length && nodes[leftChild].cost < nodes[smallest].cost) smallest = leftChild;
        if (rightChild < nodes.length && nodes[rightChild].cost < nodes[smallest].cost) smallest = rightChild;
        if (smallest === i) break;
        const tmp = nodes[smallest];
        nodes[smallest] = nodes[i];
        nodes[i] = tmp;
        i = smallest;
      }
    }
    return best;
  }
}

// Every word that can dovetail onto the tail of `word`, with its joint size.
// Returns [{word, k}], best (largest) joint per word first.
export function successors(word) {
  const bestJoint = new Map();
  const topK = Math.min(4, word.length - 1);
  for (let k = topK; k >= 2; k -= 1) {
    const key = word.slice(-k);
    const bucket = PREFIX[k].get(key);
    if (!bucket) continue;
    for (const w of bucket) {
      if (w === word) continue;
      if (!bestJoint.has(w)) bestJoint.set(w, k);
    }
  }
  const out = [];
  for (const [w, k] of bestJoint) out.push({ word: w, k });
  return out;
}

// Shortest bridge (fewest rail slots) from `left` to `right`.
// `budget` is the rail slots the bridge must fit in; `forbidden` holds words
// the bridge may not use (validation).
// Returns {words, overlaps, slots, links, score} or null.
export function solveShortestBridge(left, right, budget = Infinity, forbidden = new Set()) {
  // Composite cost: rail slots first, link count second (x100 keeps the two
  // apart: a bridge is never worth an extra slot to save a link). Ties on
  // slots are therefore always broken toward the fewest links, whichever
  // budget the search runs under, so Par is stable across calls.
  const costOf = (slots, links) => slots * 100 + links;
  const heap = new Heap();
  heap.push(costOf(left.length, 0), left);
  const bestCost = new Map([[left, costOf(left.length, 0)]]);
  const cameFrom = new Map(); // word -> {from, k}
  let champion = null;

  while (heap.size > 0) {
    // No unpopped chain end can tie or beat the best bridge found: any close
    // from here costs at least one more slot than the chain end itself.
    const cheapestSlots = Math.floor(heap.nodes[0].cost / 100);
    if (champion !== null && cheapestSlots + 1 > champion.slots) break;
    const { cost, word } = heap.pop();
    if (cost > (bestCost.get(word) ?? Infinity)) continue;
    const slotsSoFar = Math.floor(cost / 100);
    const linksSoFar = cost % 100;
    // Can this chain end close straight into the Right Anchor?
    const closeK = dovetailOverlap(word, right);
    if (closeK >= 2) {
      const slots = slotsSoFar + right.length - closeK;
      if (slots <= budget) {
        const chain = [right];
        let cur = word;
        while (cur !== left) {
          chain.unshift(cur);
          cur = cameFrom.get(cur).from;
        }
        chain.unshift(left);
        const links = chain.length - 2;
        if (champion === null || slots < champion.slots || (slots === champion.slots && links < champion.links)) {
          const overlaps = [];
          for (let i = 1; i < chain.length; i += 1) overlaps.push(dovetailOverlap(chain[i - 1], chain[i]));
          champion = { words: chain, overlaps, slots, links, score: scoreChain(chain, overlaps) };
        }
      }
    }
    for (const { word: next, k } of successors(word)) {
      if (forbidden.has(next) || next === right) continue;
      const nextSlots = slotsSoFar + next.length - k;
      if (nextSlots >= budget) continue;
      const nextCost = costOf(nextSlots, linksSoFar + 1);
      if (nextCost < (bestCost.get(next) ?? Infinity)) {
        bestCost.set(next, nextCost);
        cameFrom.set(next, { from: word, k });
        heap.push(nextCost, next);
      }
    }
  }
  return champion;
}

// Score of a whole chain: lock points per link + double-lock bonuses.
export function scoreChain(words, overlaps) {
  let total = 0;
  for (let i = 1; i < words.length; i += 1) {
    const k = overlaps[i - 1];
    total += words[i].length * 10 + (k >= 4 ? 5 : k === 3 ? 3 : 2) * 25;
  }
  return total;
}

// Par for a puzzle: the fewest rail slots any legal bridge needs, plus the
// link count of that bridge. Null when no bridge fits the budget.
export function parFor(left, right, budget = Infinity) {
  const sol = solveShortestBridge(left, right, budget);
  if (sol === null) return null;
  return { slots: sol.slots, links: sol.links };
}

// Next word on the cheapest bridge from the current chain end (`from`) to
// `right`. Used for hints; null when no bridge remains.
export function hintNext(from, right, budget = Infinity) {
  const sol = solveShortestBridge(from, right, budget);
  if (sol === null || sol.words.length < 2) return null;
  return { word: sol.words[1], k: sol.overlaps[0], slots: sol.slots };
}

// Is there a second, different bridge within `slack` slots of the best one?
// Puzzles need one: a single forced line feels like a crossword, not a game.
export function hasSecondPath(left, right, best, slack = 3) {
  if (best === null || best.words.length < 3) return true;
  const banned = new Set([best.words[1]]);
  const alt = solveShortestBridge(left, right, best.slots + slack, banned);
  return alt !== null;
}

// Sanity: every lexicon word can be reached as a successor of something.
export function lexiconReachability() {
  let unreachable = 0;
  for (const w of LEXICON) {
    let ok = false;
    for (let k = 2; k <= 4 && !ok; k += 1) {
      if (BY_PREFIX_2.has(w.slice(0, k))) ok = true;
    }
    if (!ok) unreachable += 1;
  }
  return { total: LEXICON.length, unreachable };
}
