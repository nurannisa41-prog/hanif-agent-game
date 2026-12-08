// lexicon.js — the DOVETAIL word list: lookup, prefix/suffix indexes, and
// the "core" everyday-word subset the puzzle generator draws anchors from.
//
// The raw list lives in ../vendor/wordlist.min.js (a single-line data export,
// kept out of the dossier text budget). This module is the only place that
// touches it, so the rest of the game works with plain word strings.
import { WORDS } from '../vendor/wordlist.min.js';

// Every playable word, uppercase, 3–8 letters, sorted.
export const LEXICON = WORDS;

// Fast membership test.
const WORD_SET = new Set(WORDS);

// Words a puzzle anchor or link may use: common, concrete, everyday words.
export const CORE_WORDS = WORDS.filter((w) => w.length > 3 && w.length < 8);

// Is `word` a playable DOVETAIL word? (Case-insensitive; trims whitespace.)
export function isWord(word) {
  if (typeof word !== 'string') return false;
  const clean = word.trim().toUpperCase();
  return clean.length >= 3 && clean.length <= 8 && WORD_SET.has(clean);
}

// Normalise raw player input to an uppercase word, or '' when unusable.
export function cleanWord(word) {
  if (typeof word !== 'string') return '';
  return word.trim().toUpperCase().replace(/[^A-Z]/g, '');
}

// Index words by their first `k` letters, so the solver can find every word
// that could dovetail onto a given ending in one lookup.
// Returns Map<prefix, words starting with it>.
export function buildPrefixIndex(k) {
  const byHead = new Map();
  for (const w of WORDS) {
    if (w.length <= k) continue;
    const head = w.slice(0, k);
    const bucket = byHead.get(head);
    if (bucket) bucket.push(w);
    else byHead.set(head, [w]);
  }
  return byHead;
}

// Index words by their last `k` letters, so right-side building can find
// every word that could dovetail into a given beginning.
// Returns Map<suffix, words ending with it>.
export function buildSuffixIndex(k) {
  const byTail = new Map();
  for (const w of WORDS) {
    if (w.length <= k) continue;
    const tail = w.slice(-k);
    const bucket = byTail.get(tail);
    if (bucket) bucket.push(w);
    else byTail.set(tail, [w]);
  }
  return byTail;
}
