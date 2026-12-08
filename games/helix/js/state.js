// The game's state, split into four small ledgers so each has one job: resources, the
// discovery log, core progress, and the top-level mode + timers. No drawing and no browser here.

/** Clamp a value into [lo, hi]. */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The three survey worlds, in chart order. */
const SURVEY_IDS = ['velmira', 'thessal', 'orrok'];

/** Ore, data, fuel and hull: the numbers the HUD telemetry bar shows. */
class ResourceLedger {
  constructor() {
    this.reset();
  }
  reset() {
    this.fuel = FUEL.max;
    this.hull = HULL;
    this.ore = 0;
    this.data = 0;
  }
  get score() {
    return this.ore + this.data;
  }
  addOre(amount) {
    this.ore += amount;
  }
  addData(amount) {
    this.data += amount;
  }
  burnFuel(amount) {
    this.fuel = clamp(this.fuel - amount, 0, FUEL.max);
  }
  refuel() {
    this.fuel = FUEL.max;
  }
  addFuel(amount) {
    this.fuel = clamp(this.fuel + amount, 0, FUEL.max);
  }
  damage(amount) {
    this.hull = clamp(this.hull - amount, 0, HULL);
  }
}

/** The discovery log: timestamped findings, newest last, capped so the dock never overflows. */
class DiscoveryLog {
  constructor() {
    this.entries = [];
  }
  reset() {
    this.entries.length = 0;
  }
  get count() {
    return this.entries.length;
  }
  /** Add an entry stamped with the survey clock (seconds). */
  add(elapsed, text) {
    this.entries.push({ t: Math.floor(elapsed), text });
    while (this.entries.length > 12) this.entries.shift();
  }
  /** The last n entries, for the docked log panel. */
  last(n) {
    return this.entries.slice(-n);
  }
}

/** Core progress: which survey worlds are charted, whether the relic is found, whether the
 *  Core itself is charted. The mission completes when all three survey worlds are charted. */
class CoreProgress {
  constructor() {
    this.reset();
  }
  reset() {
    this.relicFound = false;
    this.coreCharted = false;
    this.charted = { velmira: false, thessal: false, orrok: false };
  }
  get total() {
    return SURVEY_IDS.length;
  }
  get chartedCount() {
    return SURVEY_IDS.reduce((n, id) => n + (this.charted[id] ? 1 : 0), 0);
  }
  get complete() {
    return this.coreCharted;
  }
  chartWorld(id) {
    this.charted[id] = true;
    if (this.chartedCount === this.total) this.coreCharted = true;
  }
}

/** The top-level game state: mode, timers, the ship and rover, and the three ledgers above. */
class GameState {
  constructor() {
    this.progress = new CoreProgress();
    this.log = new DiscoveryLog();
    this.ledger = new ResourceLedger();
    this.reset();
  }
  reset() {
    this.over = false;
    this.overReason = '';
    this.elapsed = 0;
    this.mode = 'flight';
    this.progress.reset();
    this.log.reset();
    this.ledger.reset();
    this.log.add(0, 'Survey launched — chart the 3 worlds');
  }
}

/** Format a survey-clock time as m:ss. */
function formatClock(seconds) {
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total - mins * 60;
  return mins + ':' + (secs < 10 ? '0' + secs : '' + secs);
}
