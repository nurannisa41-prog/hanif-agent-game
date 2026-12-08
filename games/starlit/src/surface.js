// surface.js — the landing diorama: the rover rolls a spline across one screen of
// terrain to three drill nodes, the drill beam bites and the progress ring fills,
// and a dust storm front closes in on a timer. Bank the yield, or lift off early.

import { SURVEY, SITE_YIELDS } from './config.js';
import { currentSystem, logDiscovery, raiseBanner } from './state.js';
import { grantRelic, checkExpeditionEnd } from './discoveries.js';

/** Terrain height (screen y of the ground line) at spline position t in 0..1. */
export function terrainY(t) {
  return 612
    - Math.sin(t * 9.2) * 26
    - Math.sin(t * 23.7 + 1.3) * 11
    - Math.sin(t * 4.1 + 0.4) * 18;
}

/** Spline x for t: the rover's road runs from the lander to the far ridge. */
export function splineX(t) {
  return 120 + t * 1040;
}

/** Touch down: build the surface state for the current planet. */
export function landOnPlanet(state) {
  const system = currentSystem(state);
  state.surface = {
    systemId: system.id,
    roverT: 0.04,
    targetT: 0.04,
    drilling: false,
    drillProgress: 0,
    drillNode: -1,
    battery: SURVEY.batteryMax,
    stormLeft: SURVEY.stormSeconds,
    cargoNote: '',
  };
  state.mode = 'surface';
  logDiscovery(state, 'Touchdown on ' + system.planet.name, 'info');
}

/** Lift off back to flight, banking whatever the hold carries. */
export function liftOff(state) {
  state.surface = null;
  state.mode = 'flight';
  const ship = state.ship;
  const planet = currentSystem(state).planet;
  const dist = planet.radius + 120;
  ship.x = -dist * 0.7;
  ship.y = dist * 0.7;
  ship.vx = -14;
  ship.vy = 20;
  ship.trail = [];
  logDiscovery(state, 'Liftoff — cargo banked', 'info');
}

/** Nearest drill node index to the rover, or -1 when none is in reach. */
export function nodeInReach(state) {
  const surface = state.surface;
  const planet = currentSystem(state).planet;
  for (let i = 0; i < planet.sites.length; i++) {
    if (Math.abs(planet.sites[i].t - surface.roverT) < 0.03) return i;
  }
  return -1;
}

/**
 * Advance the surface one tick. input: { move: -1|0|1, drill: bool, targetT }.
 * Returns 'drilled' on the tick a node finishes.
 */
export function stepRover(state, input, dt) {
  const surface = state.surface;
  if (!surface) return null;
  const system = currentSystem(state);
  const planet = system.planet;

  if (typeof input.targetT === 'number') surface.targetT = input.targetT;
  if (input.move !== 0) {
    surface.targetT = Math.max(0.02, Math.min(0.98, surface.roverT + input.move * 0.2));
  }
  const step = (SURVEY.roverSpeed / 1040) * dt;
  const delta = surface.targetT - surface.roverT;
  if (Math.abs(delta) > 0.002 && !surface.drilling) {
    surface.roverT += Math.sign(delta) * Math.min(step, Math.abs(delta));
  }

  // The storm front closes in; when it arrives it sandblasts the hull.
  surface.stormLeft -= dt;
  if (surface.stormLeft <= 0) {
    state.ship.hull -= SURVEY.stormDamage;
    logDiscovery(state, 'Storm hit — hull ' + Math.max(0, Math.round(state.ship.hull)), 'warn');
    raiseBanner(state, 'DUST STORM — EMERGENCY LIFTOFF', 3);
    liftOff(state);
    checkExpeditionEnd(state);
    return 'storm';
  }

  const node = nodeInReach(state);
  const site = node >= 0 ? planet.sites[node] : null;
  surface.drilling = Boolean(input.drill && site && !site.drilled && surface.battery >= 1);
  if (surface.drilling) {
    surface.drillNode = node;
    surface.drillProgress += dt / SURVEY.drillSeconds;
    surface.battery = Math.max(0, surface.battery - (SURVEY.drillBattery / SURVEY.drillSeconds) * dt);
    if (surface.drillProgress >= 1) {
      surface.drillProgress = 0;
      surface.drilling = false;
      site.drilled = true;
      state.stats.drills += 1;
      applySiteYield(state, system, site);
      return 'drilled';
    }
  } else {
    surface.drillProgress = Math.max(0, surface.drillProgress - dt * 0.25);
  }
  return null;
}

/** Pay out a finished drill node: fuel, ore, data, or a relic. */
export function applySiteYield(state, system, site) {
  const ship = state.ship;
  const gain = SITE_YIELDS[site.kind] || {};
  if (gain.fuel) ship.fuel = Math.min(ship.fuelMax, ship.fuel + gain.fuel);
  if (gain.ore) ship.ore += gain.ore;
  if (gain.data) ship.data += gain.data;
  if (site.kind === 'relic') {
    grantRelic(state, system);
  } else {
    // Name the world in the yield so repeated drills on different planets
    // read as distinct finds in the log, not duplicated lines.
    const dataOrdinal = system.planet.sites
      .slice(0, system.planet.sites.indexOf(site))
      .filter((s) => s.kind === 'data').length;
    const siteName = site.kind === 'fuel' ? 'FUEL NODE'
      : site.kind === 'ore' ? 'ORE NODE'
      : dataOrdinal > 0 ? 'ARCHIVE NODE' : 'DATA CACHE';
    const label = site.kind === 'fuel' ? '+' + gain.fuel + ' fuel'
      : site.kind === 'ore' ? '+' + gain.ore + ' ore' : '+' + gain.data + ' data';
    logDiscovery(state, 'Drill · ' + siteName + ' ' + label + ' · ' + system.planet.name, 'find');
    raiseBanner(state, 'DRILL YIELD ' + label.toUpperCase(), 2.4);
  }
}
