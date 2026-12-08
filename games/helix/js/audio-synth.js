// Procedural audio: every sound is synthesized with WebAudio (oscillators + noise + envelopes).
// Zero external audio files, zero network. The synth is created lazily on the first user gesture
// (browsers block audio before interaction) and every call is a no-op until then.

/** One synth for the whole game. Call the named methods for each event. */
class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  /** Create the AudioContext on first input. Safe to call repeatedly. */
  ensure() {
    const ctx = this.ctx;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    let AC = null;
    try {
      AC = window.AudioContext || window.webkitAudioContext;
    } catch {
      return false;
    }
    if (!AC) return false;
    try {
      this.ctx = new AC();
    } catch {
      return false;
    }
    return true;
  }
  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
  /** Wire an oscillator through a gain envelope into the destination. */
  wireOsc(osc, gain, t, dur) {
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
  /** A short blip: frequency, duration, waveform, volume. */
  blip(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const level = vol || 0.12;
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    this.wireOsc(osc, gain, t, dur);
  }
  /** Filtered noise burst (drill, explosion, static). */
  noise(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 1200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
  }
  /** A data shard pops. */
  shard() {
    this.blip(880, 0.12, 'sine', 0.1, 1320);
  }
  /** A fuel cell hums. */
  fuel() {
    this.blip(330, 0.2, 'triangle', 0.12, 520);
  }
  /** A drill tick (called repeatedly while drilling). */
  drillTick() {
    this.noise(0.06, 0.08, 2400);
  }
  /** Hull damage: a dull thud. */
  hit() {
    this.noise(0.18, 0.2, 500);
    this.blip(140, 0.2, 'square', 0.08, 70);
  }
  /** A node finishes drilling: a warm chime. */
  nodeDone() {
    this.blip(523, 0.16, 'sine', 0.12);
    setTimeout(() => this.blip(784, 0.22, 'sine', 0.12), 90);
  }
  /** The relic is charted: a rising shimmer. */
  relic() {
    this.blip(660, 0.3, 'sine', 0.12, 1320);
    setTimeout(() => this.blip(990, 0.4, 'sine', 0.1, 1760), 120);
  }
  /** The shortcut jump: a sweep. */
  shortcut() {
    this.blip(220, 0.35, 'sawtooth', 0.07, 880);
  }
  /** Landing: a soft touchdown. */
  land() {
    this.blip(180, 0.25, 'triangle', 0.12, 90);
  }
  /** Game over: a low fall. */
  over() {
    this.blip(220, 0.6, 'sawtooth', 0.1, 55);
  }
  /** Mission complete: the CORE CHARTED fanfare. */
  complete() {
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i++) {
      setTimeout(() => this.blip(notes[i], 0.35, 'sine', 0.12), i * 130);
    }
  }
}
