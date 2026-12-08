// audio.js — small WebAudio synth for STARLIT SURVEY: survey pings that rise with
// progress, a discovery chime, drill clatter, jump whoosh. No audio files; every
// sound is a few oscillators, started only after the player's first gesture.

let ctx = null;

/** Create the audio context on first use (browser gesture rules). */
export function ensureAudio() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    ctx = null;
  }
  return ctx;
}

/** One short tone with an exponential decay. */
function tone(freq, seconds, type, gain, slideTo) {
  const ac = ensureAudio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + seconds);
  amp.gain.setValueAtTime(gain || 0.08, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + seconds);
}

/** Survey ping, pitch climbing with scan progress. */
export function playScanPing(progress) {
  tone(620 + progress * 520, 0.09, 'sine', 0.05);
}

/** Discovery chime: two rising notes. */
export function playDiscovery() {
  tone(880, 0.16, 'sine', 0.07);
  setTimeout(() => tone(1318, 0.22, 'sine', 0.06), 90);
}

/** Drill finish clunk and yield sparkle. */
export function playDrillDone() {
  tone(180, 0.12, 'square', 0.05, 90);
  setTimeout(() => tone(1568, 0.18, 'triangle', 0.06), 70);
}

/** Jump whoosh. */
export function playJump() {
  tone(240, 0.4, 'sawtooth', 0.04, 960);
}

/** Denied buzz (not enough fuel / credits). */
export function playDenied() {
  tone(160, 0.15, 'square', 0.05, 120);
}

/** Storm alarm. */
export function playStorm() {
  tone(440, 0.3, 'sawtooth', 0.06, 220);
}
