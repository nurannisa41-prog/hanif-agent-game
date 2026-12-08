// discoveries.js — what finding things does to the expedition: completing a survey
// charts a world, an anomaly reveals a shortcut lane on the chart, a relic recovered
// from a drill site counts toward opening the core. Discoveries change the next move.

import { laneCost, kindWord } from './galaxy.js';
import { logDiscovery, raiseBanner, chartedFraction } from './state.js';
import { EXPEDITION } from './config.js';

/** Finish surveying the current system: chart it, bank its data, reveal its secrets. */
export function completeSurvey(state, system) {
  const ship = state.ship;
  system.charted = true;
  state.stats.scans += 1;
  const dataGain = system.isCore ? 0 : 2 + (system.anomaly ? 2 : 0);
  ship.data += dataGain;
  logDiscovery(state, 'Surveyed ' + system.planet.name + ' · ' + kindWord(system.planet.kind) +
    (dataGain ? ' +' + dataGain + ' data' : ''), 'find');
  raiseBanner(state, 'WORLD SURVEYED — ' + system.planet.name.toUpperCase(), 2.6);

  if (system.relicWorld) {
    logDiscovery(state, 'Relic vault signature · ' + system.name, 'relic');
  }
  if (system.anomaly) {
    unlockShortcut(state, system);
  }
  if (system.isCore) {
    state.coreCharted = true;
    logDiscovery(state, 'CORE CHARTED — expedition complete', 'relic');
    raiseBanner(state, 'CORE CHARTED — EXPEDITION COMPLETE', 5);
    endExpedition(state, 'win');
  }
  return chartedFraction(state);
}

/** An anomaly's gift: a new gold lane from here to a far system, drawn on the chart. */
export function unlockShortcut(state, fromSystem) {
  const galaxy = state.galaxy;
  const candidates = galaxy.systems.filter((s) =>
    s.id !== fromSystem.id &&
    !galaxy.lanes.some((l) => (l.a === fromSystem.id && l.b === s.id) || (l.a === s.id && l.b === fromSystem.id)));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) =>
    Math.hypot(b.x - fromSystem.x, b.y - fromSystem.y) - Math.hypot(a.x - fromSystem.x, a.y - fromSystem.y));
  const target = candidates[0];
  const lane = {
    a: Math.min(fromSystem.id, target.id),
    b: Math.max(fromSystem.id, target.id),
    cost: Math.max(6, Math.round(laneCost(fromSystem, target) * 0.55)),
    shortcut: true,
  };
  galaxy.lanes.push(lane);
  logDiscovery(state, 'Anomaly lane to ' + target.name + ' −' + lane.cost + ' fuel', 'relic');
  raiseBanner(state, 'ANOMALY REVEALED — SHORTCUT UNLOCKED', 3.4);
  return lane;
}

/** A relic comes up the drill: count it, and at four, open the lane to the core. */
export function grantRelic(state, system) {
  state.relics += 1;
  state.relicTick = state.tick;
  logDiscovery(state, 'Relic ' + state.relics + '/' + EXPEDITION.relicGoal +
    ' recovered · ' + system.planet.name, 'relic');
  unlockShortcut(state, system);
  // Raised after the shortcut unlock so the relic moment — the bigger
  // beat — owns the banner instead of being overwritten by it. The banner
  // carries no fraction: the band's relic chip owns the count, once.
  raiseBanner(state, 'RELIC RECOVERED', 3.2);
  if (state.relics >= EXPEDITION.relicGoal && !state.coreUnlocked) {
    state.coreUnlocked = true;
    const galaxy = state.galaxy;
    let nearest = galaxy.systems[0];
    for (const s of galaxy.systems) {
      if (Math.hypot(s.x - galaxy.core.x, s.y - galaxy.core.y) <
          Math.hypot(nearest.x - galaxy.core.x, nearest.y - galaxy.core.y)) nearest = s;
    }
    galaxy.lanes.push({
      a: Math.min(nearest.id, galaxy.core.id),
      b: Math.max(nearest.id, galaxy.core.id),
      cost: 18, shortcut: true,
    });
    logDiscovery(state, 'Core lane open from ' + nearest.name, 'relic');
    raiseBanner(state, 'CORE LANE OPEN — CHART THE CORE', 4);
  }
}

/** Close the expedition with an outcome and switch to the end screen. */
export function endExpedition(state, outcome) {
  state.outcome = outcome;
  state.mode = 'end';
}

/** Lose checks run after every meaningful change: hull, days, stranded fuel. */
export function checkExpeditionEnd(state) {
  if (state.outcome) return state.outcome;
  if (state.ship.hull <= 0) { endExpedition(state, 'hull'); return 'hull'; }
  if (state.day > EXPEDITION.dayLimit) { endExpedition(state, 'time'); return 'time'; }
  return null;
}
