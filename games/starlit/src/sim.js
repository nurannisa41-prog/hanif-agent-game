// sim.js — one fixed tick of STARLIT SURVEY: routes input by mode (flight, chart,
// surface) into the ship, scan, rover and dock systems, and reports events (survey
// complete, drill yield, jump) for sound. The browser loop and the screenshot
// staging both drive the game through this single step function.

import { stepShip, jumpToSystem, canLand, checkStranded } from './flight.js';
import { stepScan } from './scan.js';
import { landOnPlanet, liftOff, stepRover } from './surface.js';
import { endExpedition } from './discoveries.js';
import { sellCargo, buyFuel, repairHull, buyUpgrade } from './economy.js';
import { chartPoint, portButtons } from './render.js';
import { currentSystem } from './state.js';

/**
 * Advance the game one tick (dt = 1/60).
 * input: { thrustX, thrustY, scan, land, chart, move, drill, click, hoverSystem }
 * Returns an array of event names for audio feedback.
 */
export function stepGame(state, input, dt) {
  const events = [];
  state.tick += 1;
  if (state.mode === 'flight') stepFlight(state, input, dt, events);
  else if (state.mode === 'chart') stepChart(state, input, events);
  else if (state.mode === 'surface') stepSurface(state, input, dt, events);
  return events;
}

/** Flight tick: thrust, survey scan, landing, stranded check. */
function stepFlight(state, input, dt, events) {
  stepShip(state, { x: input.thrustX || 0, y: input.thrustY || 0 }, dt);
  const scanned = stepScan(state, Boolean(input.scan), dt);
  if (scanned === 'complete') events.push('survey');
  if (input.land && canLand(state)) {
    landOnPlanet(state);
    events.push('land');
    return;
  }
  if (input.chart) {
    state.mode = 'chart';
    events.push('chart');
    return;
  }
  if (checkStranded(state)) {
    endExpedition(state, 'stranded');
    events.push('end');
  }
}

/** Chart tick: hover routes, click a neighbour to jump, dock trade at port. */
function stepChart(state, input, events) {
  state.hoverSystem = input.hoverSystem ?? null;
  if (input.chart) {
    state.mode = 'flight';
    events.push('chart');
    return;
  }
  if (!input.click) return;
  const { x, y } = input.click;

  if (state.ship.systemId === state.galaxy.portId) {
    for (const b of portButtons(state)) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (!b.enabled) return;
        if (b.id === 'sell') sellCargo(state);
        else if (b.id === 'fuel') buyFuel(state);
        else if (b.id === 'repair') repairHull(state);
        else if (b.id.startsWith('up:')) buyUpgrade(state, b.id.slice(3));
        events.push('trade');
        return;
      }
    }
  }

  const all = [...state.galaxy.systems, state.galaxy.core];
  for (const s of all) {
    const p = chartPoint(state, s);
    if (Math.hypot(p.x - x, p.y - y) < 30) {
      const lane = state.galaxy.lanes.find((l) =>
        (l.a === state.ship.systemId && l.b === s.id) || (l.b === state.ship.systemId && l.a === s.id));
      if (lane && jumpToSystem(state, lane)) events.push('jump');
      else if (lane) events.push('denied');
      return;
    }
  }
}

/** Surface tick: drive the spline, drill, lift off. */
function stepSurface(state, input, dt, events) {
  let targetT;
  if (input.click) {
    targetT = Math.max(0.02, Math.min(0.98, (input.click.x - 120) / 1040));
  }
  const result = stepRover(state, {
    move: input.move || 0,
    drill: Boolean(input.drill),
    targetT,
  }, dt);
  if (result === 'drilled') events.push('drill');
  if (result === 'storm') events.push('storm');
  if (input.land && state.mode === 'surface') {
    liftOff(state);
    events.push('land');
  }
}

/** The system under a chart click/hover point, for input translation. */
export function systemAtPoint(state, x, y) {
  const all = [...state.galaxy.systems, state.galaxy.core];
  for (const s of all) {
    const p = chartPoint(state, s);
    if (Math.hypot(p.x - x, p.y - y) < 34) return s.id;
  }
  return null;
}

/** Convenience for staging and tests: is the ship docked at Port Meridian? */
export function atPort(state) {
  return currentSystem(state).isPort;
}
