// state.js — the expedition itself: one plain object holding the ship, the chart,
// the discovery log and every counter the HUD shows. newExpedition(seed) builds it;
// the sim modules (flight, scan, surface, discoveries, economy) mutate it one fixed
// tick at a time, so the same seed and inputs always reach the same state.

import { generateGalaxy } from './galaxy.js';
import { EXPEDITION, SHIP, SURVEY } from './config.js';

/** Start a fresh expedition at Port Meridian from a seed. */
export function newExpedition(seed) {
  const galaxy = generateGalaxy(seed);
  const state = {
    seed,
    tick: 0,
    mode: 'title', // title | chart | flight | surface | end
    galaxy,
    ship: {
      systemId: galaxy.portId,
      x: -430, y: 150, vx: 26, vy: -8, angle: -0.4,
      fuel: EXPEDITION.startFuel, fuelMax: 100,
      hull: 100, hullMax: 100,
      credits: EXPEDITION.startCredits,
      data: 0, ore: 0,
      upgrades: { engine: 0, scanner: 0, tank: 0, hull: 0 },
      trail: [],
      thrusting: false,
      scooping: false,
    },
    day: 1,
    relics: 0,
    coreUnlocked: false,
    coreCharted: false,
    log: [],
    banner: null, // { text, untilTick }
    scan: { active: false, progress: 0, pulse: 0 },
    surface: null, // set by landOnPlanet in surface.js
    hoverSystem: null,
    outcome: null, // 'win' | 'stranded' | 'hull' | 'time'
    stats: { jumps: 0, scans: 0, drills: 0, discoveries: 0 },
    message: '',
  };
  logDiscovery(state, 'Expedition begins at Port Meridian', 'info');
  logDiscovery(state, 'Recover 4 relics. Chart the core.', 'info');
  return state;
}

/** The system the ship is currently in (the core counts as a system). */
export function currentSystem(state) {
  if (state.ship.systemId === state.galaxy.core.id) return state.galaxy.core;
  return state.galaxy.systems[state.ship.systemId];
}

/** Share of the 16 chartable systems surveyed so far, 0..1. */
export function chartedFraction(state) {
  const done = state.galaxy.systems.filter((s) => s.charted).length;
  return done / state.galaxy.systems.length;
}

/** Append a discovery-log entry (the HUD shows the newest seven discoveries). */
export function logDiscovery(state, text, kind) {
  state.log.push({ text: text.slice(0, 42), kind: kind || 'info', tick: state.tick });
  if (state.log.length > 32) state.log.shift();
  state.stats.discoveries += kind === 'find' ? 1 : 0;
}

/** Raise a centre banner for a few seconds of sim time. */
export function raiseBanner(state, text, seconds) {
  state.banner = { text, untilTick: state.tick + Math.round((seconds || 3.2) * 60) };
}

/** Thrust acceleration with engine upgrades applied. */
export function thrustAccel(state) {
  return SHIP.thrustAccel + SHIP.engineBonus * state.ship.upgrades.engine;
}

/** Seconds a full survey takes with scanner upgrades applied. */
export function scanSeconds(state) {
  return SURVEY.scanSeconds * Math.pow(SURVEY.scannerBonus, state.ship.upgrades.scanner);
}
