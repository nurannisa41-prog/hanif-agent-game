// THE SILT LANTERN — game engine: state, actions, undo, solver surface.
//
// The engine is pure logic with no DOM access, so the solver test in
// tests/solver.mjs imports this exact file and proves properties of the
// same transitions the browser game plays. Interactions resolve fully —
// flags, inventory, dialogue — before any animation reads the result.

import {
  ACTIONS,
  ACTION_BY_ID,
  LOOK_LINES,
  OPENING_LINE,
  SCENE_ENTRY_X,
  journalCount,
} from './scenes.js';
import { cloneRain, createRain } from './rain.js';

export const FLAG_NAMES = [
  'shedOpen',
  'wickFitted',
  'oilPoured',
  'lanternLit',
  'hintHeard',
  'crankFitted',
  'gateOpen',
  'ropeTied',
  'bellRung',
  'ropeEarly',
  'haulAccepted',
  'routeHaul',
];

export const ITEM_NAMES = ['key', 'oil', 'wick', 'crank', 'rope'];

/** The start state: yard at dusk, lantern dark, shed locked, rain seed 1. */
export function createState(seed = 1) {
  const flags = {};
  for (const name of FLAG_NAMES) flags[name] = false;
  return {
    scene: 'yard',
    items: {},
    flags,
    crankTurns: 0,
    misoStage: 0,
    moves: 0,
    secretBell: false,
    selected: null,
    dialogue: OPENING_LINE,
    niaX: SCENE_ENTRY_X.yard,
    rain: createRain(seed),
    history: [],
  };
}

/** Snapshot without the history stack itself (snapshots nest one deep). */
function snapshot(state) {
  return {
    scene: state.scene,
    items: { ...state.items },
    flags: { ...state.flags },
    crankTurns: state.crankTurns,
    misoStage: state.misoStage,
    moves: state.moves || 0,
    secretBell: !!state.secretBell,
    selected: state.selected,
    dialogue: state.dialogue,
    niaX: state.niaX,
    rain: cloneRain(state.rain),
  };
}

export function cloneState(state) {
  const copy = snapshot(state);
  copy.history = state.history.slice();
  return copy;
}

/** True when every declarative need of the action holds in `state`. */
export function canApply(state, action) {
  const n = action.needs || {};
  if (n.scene && state.scene !== n.scene) return false;
  for (const item of n.items || []) if (!state.items[item]) return false;
  for (const item of n.notItems || []) if (state.items[item]) return false;
  for (const [flag, want] of Object.entries(n.flags || {})) {
    if (state.flags[flag] !== want) return false;
  }
  if (n.anyFlag && !n.anyFlag.some((flag) => state.flags[flag])) return false;
  if (n.turnsBelow !== undefined && state.crankTurns >= n.turnsBelow) return false;
  return true;
}

/**
 * Apply an action by id. Returns {state, dialogue, pop, journalDelta} with
 * a fresh state, or null when the action is not currently applicable.
 * The previous state is pushed onto the undo history, rain included, so
 * undo restores the exact frame the player saw.
 */
export function applyAction(state, actionId) {
  const action = ACTION_BY_ID[actionId];
  if (!action || !canApply(state, action)) return null;
  const before = state;
  const after = cloneState(state);
  after.history.push(snapshot(before));
  action.apply(after);
  // Par counter: every applied action counts except talking to Miso, so
  // taking a hint never costs the shift rating. Accepting Miso's haul
  // offer is part of that conversation, so it is free too. moves stays
  // out of the solver's state key — it rates runs, it never gates them.
  if (actionId !== 'talk_miso' && actionId !== 'accept_haul') after.moves = (after.moves || 0) + 1;
  const dialogue = action.say ? action.say(before, after) : null;
  if (dialogue) after.dialogue = dialogue;
  if (actionId !== 'talk_miso') after.selected = null;
  if (after.scene !== before.scene) after.niaX = SCENE_ENTRY_X[after.scene];
  return {
    state: after,
    dialogue: after.dialogue,
    pop: action.pop || null,
    journalDelta: journalCount(after) - journalCount(before),
  };
}

/** Restore the previous snapshot, or return null at the start of history. */
export function undo(state) {
  if (state.history.length === 0) return null;
  const restored = cloneState(state.history[state.history.length - 1]);
  restored.history = state.history.slice(0, -1);
  return restored;
}

// ------------------------------------------------------------ click routing
//
// A plain click on a hotspot resolves to the most useful applicable action
// (the lantern fits, pours, then lights across successive clicks) or to a
// look line. A click with an item selected resolves through the use table.
// Both return {actionId} or {dialogue}; the renderer plays either.

function lanternClick(state) {
  const f = state.flags;
  if (f.lanternLit) return { dialogue: LOOK_LINES.look_lantern_lit };
  if (!f.wickFitted && state.items.wick) return { actionId: 'fit_wick' };
  if (!f.oilPoured && state.items.oil) return { actionId: 'pour_oil' };
  if (f.wickFitted && f.oilPoured) return { actionId: 'light_lantern' };
  return { dialogue: LOOK_LINES.look_lantern_dark };
}

function shedClick(state) {
  if (!state.flags.shedOpen) {
    return state.items.key ? { actionId: 'unlock_shed' } : { dialogue: LOOK_LINES.look_shed_locked };
  }
  return { actionId: 'enter_shed' };
}

function wheelClick(state) {
  const f = state.flags;
  if (f.gateOpen) return { dialogue: LOOK_LINES.look_wheel_open };
  if (!f.crankFitted) {
    return state.items.crank ? { actionId: 'fit_crank' } : { dialogue: LOOK_LINES.look_wheel_bare };
  }
  if (!f.lanternLit) return { dialogue: LOOK_LINES.look_wheel_dark };
  return { actionId: 'crank_wheel' };
}

function gaugeClick(state) {
  return { dialogue: state.flags.lanternLit ? LOOK_LINES.look_gauge_lit : LOOK_LINES.look_gauge_dark };
}

export function resolveClick(state, hotspotId) {
  const f = state.flags;
  if (state.scene === 'yard') {
    switch (hotspotId) {
      case 'miso': return { actionId: 'talk_miso' };
      case 'lantern': return lanternClick(state);
      case 'shed': return shedClick(state);
      case 'crate': return state.items.key ? { dialogue: LOOK_LINES.look_crate } : { actionId: 'search_crate' };
      case 'barrel':
        if (state.items.crank) return { dialogue: LOOK_LINES.look_barrel_done };
        return (f.hintHeard || f.lanternLit) ? { actionId: 'search_barrel' } : { dialogue: LOOK_LINES.look_barrel_dark };
      case 'gauge': return gaugeClick(state);
      case 'gateNav': return { actionId: 'goto_gate' };
      default: break;
    }
  }
  if (state.scene === 'shed') {
    switch (hotspotId) {
      case 'oilcan': return state.items.oil ? { dialogue: LOOK_LINES.look_oilcan_done } : { actionId: 'take_oil' };
      case 'wicktin': return state.items.wick ? { dialogue: LOOK_LINES.look_wicktin_done } : { actionId: 'take_wick' };
      case 'rope': return state.items.rope ? { dialogue: LOOK_LINES.look_rope_done } : { actionId: 'take_rope' };
      case 'fusebox': return { dialogue: LOOK_LINES.look_fusebox };
      case 'window': return { dialogue: LOOK_LINES.look_window };
      case 'yardNav': return { actionId: 'exit_shed' };
      default: break;
    }
  }
  if (state.scene === 'gate') {
    switch (hotspotId) {
      case 'wheel': return wheelClick(state);
      case 'hook': return { dialogue: LOOK_LINES.look_hook };
      case 'bell':
        if (f.bellRung) return { dialogue: LOOK_LINES.look_bell_rung };
        if (f.gateOpen) return { actionId: 'ring_bell' };
        // The haul signal: with Miso's chain ready, one bell note at the
        // gate is the order — she hauls, the gate opens, the ferry hears.
        if (f.haulAccepted && f.lanternLit) return { actionId: 'haul_gate' };
        // The secret: one soft note before the gate opens, once the
        // lantern is lit. Dialogue + feedback only; the renderer sets
        // secretBell, which Miso's next line remembers. No solver state.
        if (f.lanternLit && !state.secretBell) return { dialogue: LOOK_LINES.secret_bell, secret: 'bell' };
        if (state.secretBell) return { dialogue: LOOK_LINES.look_bell_luck };
        return { dialogue: LOOK_LINES.look_bell_early };
      case 'gauge': return gaugeClick(state);
      case 'mooring':
        if (f.ropeTied) return { dialogue: LOOK_LINES.look_mooring_tied };
        return state.items.rope ? { actionId: 'tie_rope' } : { dialogue: LOOK_LINES.look_mooring };
      case 'yardNav': return { actionId: 'goto_yard' };
      default: break;
    }
  }
  return { dialogue: LOOK_LINES.wrong_use };
}

export function resolveUse(state, hotspotId, itemId) {
  const f = state.flags;
  if (hotspotId === 'lantern') {
    if (itemId === 'wick') return f.wickFitted ? { dialogue: LOOK_LINES.look_wick_seated } : { actionId: 'fit_wick' };
    if (itemId === 'oil') return f.oilPoured ? { dialogue: LOOK_LINES.look_oil_full } : { actionId: 'pour_oil' };
    if (itemId === 'key') return { dialogue: LOOK_LINES.wrong_key_lantern };
    return { dialogue: LOOK_LINES.wrong_use };
  }
  if (hotspotId === 'shed' && itemId === 'key') return shedClick(state);
  if (hotspotId === 'wheel') {
    if (itemId === 'crank') return wheelClick(state);
    if (itemId === 'oil') return { dialogue: LOOK_LINES.wrong_oil_wheel };
    return { dialogue: LOOK_LINES.wrong_use };
  }
  if (hotspotId === 'mooring' && itemId === 'rope') return resolveClick(state, 'mooring');
  if (hotspotId === 'miso') return { dialogue: LOOK_LINES.look_miso_item };
  if (hotspotId === 'gauge') return gaugeClick(state);
  return { dialogue: LOOK_LINES.wrong_use };
}

// ------------------------------------------------------------ solver surface

/** Compact key for the abstract state the solver searches. */
export function stateKey(state) {
  const itemBits = ITEM_NAMES.map((n) => (state.items[n] ? '1' : '0')).join('');
  const flagBits = FLAG_NAMES.map((n) => (state.flags[n] ? '1' : '0')).join('');
  return `${state.scene}|${itemBits}|${flagBits}|${state.crankTurns}|${state.misoStage}`;
}

export function applicableActions(state) {
  return ACTIONS.filter((a) => canApply(state, a));
}

export function isWin(state) {
  return state.flags.bellRung === true;
}
