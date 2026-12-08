// audio.js — procedural Web Audio sounds, zero external files. A wood clack
// for locks (filtered noise burst plus a low thump), a brass snap for joints
// (bright metallic ping), a dull buzz for rejects, and a small arpeggio for
// a finished bridge. Everything is lazy: no AudioContext exists until the
// first user gesture, so headless screenshots stay silent and error-free.
let shared = null;
let soundOn = true;

export function setEnabled(on) {
  soundOn = on;
}

function context() {
  if (!soundOn) {
    return null;
  }
  try {
    if (!shared) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) {
        return null;
      }
      shared = new AC();
    }
    if (shared.state === "suspended") {
      void shared.resume();
    }
    return shared;
  } catch {
    return null;
  }
}

function tone(freq, dur, type, gain, when = 0, slideTo = null) {
  const ac = context();
  if (!ac) {
    return;
  }
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, filterFreq, gain) {
  const ac = context();
  if (!ac) {
    return;
  }
  const t0 = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let i = 0;
  while (i < len) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    i += 1;
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = filterFreq;
  filter.Q.value = 1.2;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start(t0);
}

// Wood clack: a tile landing on the bench.
export function clack() {
  noiseBurst(0.07, 1400, 0.5);
  tone(180, 0.09, "sine", 0.25, 0, 90);
}

// Brass snap: a joint locking in.
export function snap() {
  tone(1180, 0.22, "triangle", 0.22, 0, 1560);
  tone(1760, 0.16, "sine", 0.12);
}

// Dull buzz: a rejected word.
export function error() {
  tone(150, 0.16, "square", 0.12, 0, 110);
}

// Tiny tick for buttons and key presses.
export function tick() {
  tone(900, 0.04, "sine", 0.08);
}

// Bridge-complete arpeggio.
export function win() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  let i = 0;
  while (i < notes.length) {
    tone(notes[i], 0.28, "triangle", 0.2, i * 0.09);
    i += 1;
  }
}

// Ledger fanfare (two chords).
export function fanfare() {
  const first = [523.25, 659.25, 783.99];
  const second = [659.25, 783.99, 1046.5];
  for (const f of first) {
    tone(f, 0.5, "triangle", 0.16, 0);
  }
  for (const f of second) {
    tone(f, 0.5, "triangle", 0.16, 0.22);
  }
}
