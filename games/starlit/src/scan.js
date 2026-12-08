// scan.js — the survey scan: hold position near a world and the pulse ring answers,
// progress climbs on the planet, and at 100% the world is charted and its sites,
// anomalies and relic vaults stand revealed. Scan before you spend.

import { SHIP } from './config.js';
import { currentSystem, scanSeconds } from './state.js';
import { completeSurvey } from './discoveries.js';

/** Distance from ship to the system's planet centre. */
export function shipPlanetDistance(state) {
  return Math.hypot(state.ship.x, state.ship.y);
}

/**
 * Advance the scan one tick. `holding` is the scan key; the scan only progresses
 * inside scan range of an uncharted world. Returns 'complete' on the finishing tick.
 */
export function stepScan(state, holding, dt) {
  const system = currentSystem(state);
  const scan = state.scan;
  scan.pulse = (scan.pulse + dt * 0.9) % 1;
  if (system.charted) {
    scan.active = false;
    scan.progress = 0;
    return null;
  }
  const inRange = shipPlanetDistance(state) < SHIP.scanRange;
  scan.active = holding && inRange;
  if (!scan.active) {
    scan.progress = Math.max(0, scan.progress - dt * 0.12);
    return null;
  }
  scan.progress += dt / scanSeconds(state);
  if (scan.progress >= 1) {
    scan.progress = 0;
    scan.active = false;
    completeSurvey(state, system);
    return 'complete';
  }
  return null;
}
