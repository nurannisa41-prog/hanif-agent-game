// The HUD controller: one sync pass keeps the persistent HUD identical in every mode.
// The HUD lives in the DOM (see hud.css): a thin top telemetry bar plus a narrow
// docked Discovery Log on the right. A value reaches the DOM only when it changes,
// so a steady frame allocates nothing.

/** The HUD element ids, in the order they are looked up. */
const HUD_IDS = ['hud-fuel', 'hud-hull', 'hud-ore', 'hud-data', 'hud-core', 'hud-relic',
  'hud-mode-flight', 'hud-mode-chart', 'hud-mode-surface', 'hud-log-list', 'hud-banner',
  'hud-prompt'];

/** Make one span carrying a class and some text, for building log rows. */
function makeSpan(doc, cls, text) {
  const node = doc.createElement('span');
  node.className = cls;
  node.textContent = text;
  return node;
}

/** Build one log entry row (time + text) for the docked Discovery Log. */
function buildLogEntry(doc, entry) {
  const row = doc.createElement('div');
  row.className = 'log-entry';
  row.appendChild(makeSpan(doc, 'log-time', formatClock(entry.t)));
  row.appendChild(makeSpan(doc, 'log-text', entry.text));
  return row;
}

/** Hull bar: filled hearts for the hull that remains, empty hearts up to the max. */
function heartBar(hull) {
  let bar = '';
  for (let i = 0; i < HULL; i++) bar += i < hull ? '♥' : '♡';
  return bar;
}

/** Reads the game state and writes the HUD. One instance, shared by every mode. */
class HudController {
  constructor(doc) {
    this.doc = doc;
    this.cache = {};
    this.el = {};
    for (const id of HUD_IDS) this.el[id] = doc.getElementById(id);
  }
  /** Remember a value; reports true when it changed since the last call. */
  changed(key, value) {
    if (this.cache[key] === value) return false;
    this.cache[key] = value;
    return true;
  }
  /** Write text only when it changed. */
  set(id, value) {
    if (!this.changed(id, value)) return;
    const node = this.el[id];
    if (node) node.textContent = value;
  }
  /** Toggle a class only when it changed. */
  setClass(id, cls, on) {
    if (!this.changed(id + ':' + cls, on)) return;
    const node = this.el[id];
    if (node) node.classList.toggle(cls, on);
  }
  /** The telemetry bar (fuel, hull, ore, data, core, relic) and the mode buttons. */
  syncTelemetry(game) {
    const ledger = game.state.ledger;
    const progress = game.state.progress;
    const mode = game.state.mode;
    this.set('hud-fuel', 'FUEL ' + Math.round(ledger.fuel) + '%');
    this.setClass('hud-fuel', 'low', ledger.fuel < 25);
    this.set('hud-hull', 'HULL ' + heartBar(ledger.hull));
    this.setClass('hud-hull', 'low', ledger.hull <= 1);
    this.set('hud-ore', 'ORE ' + ledger.ore);
    this.set('hud-data', 'DATA ' + ledger.data);
    this.set('hud-core', 'CORE ' + progress.chartedCount + '/' + progress.total);
    this.setClass('hud-core', 'done', progress.complete);
    this.set('hud-relic', progress.relicFound ? '[R] RELIC ✓' : '[R] RELIC');
    this.setClass('hud-relic', 'active', progress.relicFound);
    const modes = [
      ['hud-mode-flight', 'flight'],
      ['hud-mode-chart', 'chart'],
      ['hud-mode-surface', 'surface'],
    ];
    for (const pair of modes) this.setClass(pair[0], 'on', mode === pair[1]);
  }
  /** The docked Discovery Log: the last three findings, newest at the bottom. (Rev 5: five
   *  lines wrapped into a wall of small text at thumbnail scale; three keeps the dock a slim
   *  rail. The log itself still keeps twelve entries.) */
  syncLog(game) {
    const entries = game.state.log.last(3);
    const parts = [];
    for (const e of entries) parts.push(e.t + '|' + e.text);
    const key = parts.join('\n');
    if (this.cache['hud-log-list'] === key) return;
    this.cache['hud-log-list'] = key;
    const list = this.el['hud-log-list'];
    if (!list) return;
    list.innerHTML = '';
    for (const e of entries) list.appendChild(buildLogEntry(this.doc, e));
  }
  /** Sync every HUD element from the game. Call once per frame. */
  sync(game) {
    this.syncTelemetry(game);
    this.syncLog(game);
    // CORE CHARTED ribbon: a non-modal top strip, shown only when the survey is complete.
    this.setClass('hud-banner', 'show', game.state.progress.complete);
    // Contextual prompt (one line, bottom-centre of the playfield).
    this.set('hud-prompt', game.prompt || '');
  }
}
