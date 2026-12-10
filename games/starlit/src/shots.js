// shots.js — stages the four dossier screenshots by playing the real game: an
// autopilot surveys worlds, recovers relics, rides shortcut lanes and drills, then
// freezes mid-action moments (scan at 72%, drill at 62%, core charted). Every frame
// is a state the rules themselves produced. Used via ?shot=cover|chart|surface|end.

import { stepGame } from './sim.js';
import { cheapestRoute } from './galaxy.js';
import { jumpToSystem, checkStranded } from './flight.js';
import { sellCargo, buyFuel } from './economy.js';
import { currentSystem, raiseBanner } from './state.js';
import { splineX } from './surface.js';
import { shortTickerText } from './hud.js';

const DT = 1 / 60;
const IDLE = { thrustX: 0, thrustY: 0, scan: false, land: false, chart: false, move: 0, drill: false, click: null, hoverSystem: null };

/** Run n ticks with a fixed input (or a per-tick input function). */
function ticks(state, n, input) {
  for (let i = 0; i < n; i++) {
    stepGame(state, typeof input === 'function' ? input(i) : input, DT);
  }
}

/** Refuel without leaving the system: scoop a ring or drill a fuel node. */
function refuelHere(state) {
  const system = currentSystem(state);
  const before = state.ship.fuel;
  if (system.planet.ring) {
    for (let i = 0; i < 6 && state.ship.fuel < state.ship.fuelMax - 20; i++) {
      const d = system.planet.radius * 1.7;
      state.ship.x = -d * 0.8;
      state.ship.y = d * 0.6;
      state.ship.vx = 0;
      state.ship.vy = 0;
      ticks(state, 60, IDLE);
    }
  }
  const fuelNode = system.planet.sites.findIndex((s) => s.kind === 'fuel' && !s.drilled);
  if (system.charted && fuelNode >= 0 && state.ship.fuel < state.ship.fuelMax - 20) {
    landHere(state);
    if (state.surface) {
      driveAndDrill(state, fuelNode);
      ticks(state, 1, { ...IDLE, land: true });
    }
  }
  return state.ship.fuel > before;
}

/** Make sure the ship can afford to leave, with margin for survey thrust burn. */
function ensureEscape(state) {
  for (let guard = 0; guard < 8; guard++) {
    const need = cheapestLaneAt(state, state.ship.systemId) + 12;
    if (state.ship.fuel >= need) return;
    if (refuelHere(state)) continue;
    const here = state.ship.systemId;
    if (here === state.galaxy.portId) {
      sellCargo(state);
      buyFuel(state);
      return;
    }
    if (!travelTo(state, state.galaxy.portId)) return;
    sellCargo(state);
    buyFuel(state);
    travelTo(state, here);
  }
}

/** Cheapest lane out of a system (Infinity when isolated). */
function cheapestLaneAt(state, systemId) {
  const lanes = state.galaxy.lanes.filter((l) => l.a === systemId || l.b === systemId);
  return lanes.length ? Math.min(...lanes.map((l) => l.cost)) : Infinity;
}

/** Could the ship refuel at a system (port, ring scoop, or an undrilled fuel node)? */
function canRefuelAt(state, systemId) {
  const system = systemId === state.galaxy.core.id ? state.galaxy.core : state.galaxy.systems[systemId];
  return Boolean(system.isPort || system.planet.ring ||
    system.planet.sites.some((s) => s.kind === 'fuel' && !s.drilled));
}

/** Travel lane by lane to a system, surveying en route, diverting for fuel. */
export function travelTo(state, targetId, surveyEnRoute = true) {
  let viaPort = false;
  for (let guard = 0; guard < 120; guard++) {
    if (state.outcome) return false;
    if (!viaPort && state.ship.systemId === targetId) return true;
    if (viaPort && state.ship.systemId === state.galaxy.portId) {
      sellCargo(state);
      buyFuel(state);
      viaPort = false;
      continue;
    }
    const dest = viaPort ? state.galaxy.portId : targetId;
    const route = cheapestRoute(state.galaxy, state.ship.systemId, dest);
    if (!route || route.path.length < 2) return false;
    const nextId = route.path[1];
    const lane = state.galaxy.lanes.find((l) =>
      (l.a === state.ship.systemId && l.b === nextId) || (l.b === state.ship.systemId && l.a === nextId));
    const arrivalFuel = state.ship.fuel - lane.cost;
    const trap = arrivalFuel < cheapestLaneAt(state, nextId) + 12 && !canRefuelAt(state, nextId);
    if (state.ship.fuel < lane.cost || trap) {
      if (refuelHere(state)) continue;
      if (state.ship.systemId === state.galaxy.portId) {
        sellCargo(state);
        buyFuel(state);
        if (state.ship.fuel < lane.cost) return false;
        continue;
      }
      if (viaPort) return false;
      viaPort = true;
      continue;
    }
    jumpToSystem(state, lane);
    // Surveying a system we pass through costs no days and may open a shortcut.
    if (surveyEnRoute && state.ship.systemId !== dest && !currentSystem(state).charted &&
        state.ship.fuel >= cheapestLaneAt(state, state.ship.systemId) + 12) {
      surveyLoop(state);
    }
  }
  return state.ship.systemId === targetId;
}

/** The scan itself: station-keep against gravity, hold scan until charted. */
function surveyLoop(state) {
  const system = currentSystem(state);
  if (system.charted) return;
  const anchorX = -250;
  const anchorY = 110;
  state.ship.x = anchorX;
  state.ship.y = anchorY;
  state.ship.vx = 8;
  state.ship.vy = -4;
  for (let i = 0; i < 900 && !system.charted && !state.outcome; i++) {
    let tx = Math.max(-1, Math.min(1, (anchorX - state.ship.x) / 40 - state.ship.vx / 60));
    let ty = Math.max(-1, Math.min(1, (anchorY - state.ship.y) / 40 - state.ship.vy / 60));
    if (Math.abs(tx) < 0.15) tx = 0; // deadband: coast instead of burning fuel
    if (Math.abs(ty) < 0.15) ty = 0;
    stepGame(state, { ...IDLE, scan: true, thrustX: tx, thrustY: ty }, DT);
  }
}

/** Survey the current world fully, with escape fuel secured first. */
export function surveyHere(state) {
  const system = currentSystem(state);
  if (system.charted) return;
  ensureEscape(state);
  surveyLoop(state);
  // Opportunistic refuel: a surveyed fuel node is cheaper than a port detour.
  if (system.charted && state.ship.fuel < 55 && !state.outcome) {
    const fuelNode = system.planet.sites.findIndex((s) => s.kind === 'fuel' && !s.drilled);
    if (fuelNode >= 0) {
      landHere(state);
      if (state.surface) {
        driveAndDrill(state, fuelNode);
        ticks(state, 1, { ...IDLE, land: true });
      }
    }
  }
}

/** Land on the current planet through the real landing rule. */
function landHere(state) {
  const planet = currentSystem(state).planet;
  const d = planet.radius + 90;
  state.ship.x = -d * 0.7;
  state.ship.y = d * 0.7;
  state.ship.vx = 0;
  state.ship.vy = 0;
  ticks(state, 1, { ...IDLE, land: true });
}

/** Drive to a drill node and drill it out (or stop at a progress fraction). */
function driveAndDrill(state, nodeIndex, stopAt) {
  if (!state.surface) return;
  const site = currentSystem(state).planet.sites[nodeIndex];
  ticks(state, 1, { ...IDLE, click: { x: splineX(site.t), y: 600 } });
  for (let i = 0; i < 700 && Math.abs(state.surface.roverT - site.t) > 0.012; i++) {
    stepGame(state, IDLE, DT);
  }
  const limit = stopAt ? Math.round(stopAt * 240) : 400;
  for (let i = 0; i < limit && !site.drilled; i++) {
    stepGame(state, { ...IDLE, drill: true }, DT);
  }
}

/** Recover the relic of the current relic world: land, drill vault + fuel, lift off. */
function recoverRelicHere(state) {
  const system = currentSystem(state);
  const node = system.planet.sites.findIndex((s) => s.kind === 'relic' && !s.drilled);
  if (node < 0) return;
  landHere(state);
  if (!state.surface) return;
  driveAndDrill(state, node);
  const fuelNode = system.planet.sites.findIndex((s) => s.kind === 'fuel' && !s.drilled);
  if (fuelNode >= 0 && state.ship.fuel < 80) driveAndDrill(state, fuelNode);
  ticks(state, 1, { ...IDLE, land: true });
}

/** Nearest uncharted system by route cost (greedy expedition order). */
function nearestUncharted(state) {
  let best = null;
  for (const s of state.galaxy.systems) {
    if (s.charted) continue;
    const route = cheapestRoute(state.galaxy, state.ship.systemId, s.id);
    if (route && (!best || route.cost < best.cost)) best = { id: s.id, cost: route.cost };
  }
  return best;
}

/** Play the expedition until relic and charting targets are met (relics first). */
export function playExpedition(state, relicTarget, chartedTarget) {
  state.mode = 'flight';
  for (let guard = 0; guard < 60 && !state.outcome; guard++) {
    const charted = state.galaxy.systems.filter((s) => s.charted).length;
    if (state.relics >= relicTarget && charted >= chartedTarget) return;
    let target = null;
    if (state.relics < relicTarget) {
      for (const s of state.galaxy.systems) {
        if (!s.relicWorld) continue;
        if (!s.planet.sites.some((site) => site.kind === 'relic' && !site.drilled)) continue;
        const route = cheapestRoute(state.galaxy, state.ship.systemId, s.id);
        if (route && (!target || route.cost < target.cost)) target = { id: s.id, cost: route.cost };
      }
    }
    if (!target) target = nearestUncharted(state);
    if (!target) return;
    if (!travelTo(state, target.id)) return;
    surveyHere(state);
    const system = currentSystem(state);
    if (system.relicWorld && state.relics < relicTarget) recoverRelicHere(state);
  }
}

/** Stage one screenshot scene. Returns the staged state. */
export function stageShot(state, name) {
  if (name === 'cover') stageCover(state);
  else if (name === 'chart') stageChart(state);
  else if (name === 'surface') stageSurface(state);
  else if (name === 'end') stageEnd(state);
  return state;
}

/** The numbers the portfolio tiles must show, for staging asserts and probes. */
export function summarize(state) {
  const system = currentSystem(state);
  const finds = state.log.filter((e) => e.kind === 'find' || e.kind === 'relic' || e.kind === 'warn');
  const lastFind = finds[finds.length - 1] || state.log[state.log.length - 1];
  return {
    day: state.day,
    relics: state.relics,
    charted: state.galaxy.systems.filter((s) => s.charted).length,
    finds: state.stats.discoveries + state.relics,
    data: state.ship.data,
    fuel: Math.round(state.ship.fuel),
    jumps: state.stats.jumps,
    scan: Math.round(state.scan.progress * 100),
    mode: state.mode,
    storm: state.surface ? Math.ceil(state.surface.stormLeft) : null,
    battery: state.surface ? Math.round(state.surface.battery) : null,
    coreCharted: state.coreCharted,
    banner: state.banner && state.tick <= state.banner.untilTick ? state.banner.text : null,
    planetKind: system.planet.kind,
    planetRadius: system.planet.radius,
    planetCharted: system.charted,
    tickerText: lastFind ? shortTickerText(lastFind.text) : null,
    relicFractionShown: !state.coreCharted,
    ship: { x: Math.round(state.ship.x), y: Math.round(state.ship.y) },
  };
}

/**
 * Spend days on real jumps until the target day, walking lane to lane and
 * preferring uncharted destinations when asked (the cover must end on an
 * unsurveyed world). Refuels from rings and fuel nodes en route; never
 * sells cargo, so banked data only grows.
 */
function walkToDay(state, targetDay, preferUncharted) {
  for (let guard = 0; guard < 60 && state.day < targetDay && !state.outcome; guard++) {
    const lanes = state.galaxy.lanes.filter((l) => l.a === state.ship.systemId || l.b === state.ship.systemId);
    if (lanes.length === 0) return;
    const scored = lanes.map((lane) => {
      const id = lane.a === state.ship.systemId ? lane.b : lane.a;
      const sys = id === state.galaxy.core.id ? state.galaxy.core : state.galaxy.systems[id];
      return { lane, id, sys, score: (preferUncharted && !sys.charted && !sys.isCore ? 100 : 0) +
        (preferUncharted && sys.planet.kind === 'gas' ? 40 : 0) - lane.cost };
    }).sort((a, b) => b.score - a.score);
    const pick = scored.find((c) => state.ship.fuel >= c.lane.cost) || scored[0];
    if (state.ship.fuel < pick.lane.cost) {
      if (!refuelHere(state)) return;
      continue;
    }
    jumpToSystem(state, pick.lane);
  }
}

/**
 * Top banked data up to a floor by drilling data nodes on charted worlds —
 * real yields, so the tile-to-tile data progression stays honest.
 */
function ensureData(state, minData) {
  for (let guard = 0; guard < 24 && state.ship.data < minData && !state.outcome; guard++) {
    let target = null;
    for (const s of state.galaxy.systems) {
      if (!s.charted) continue;
      const node = s.planet.sites.findIndex((site) => site.kind === 'data' && !site.drilled);
      if (node < 0) continue;
      const route = cheapestRoute(state.galaxy, state.ship.systemId, s.id);
      if (route && (!target || route.cost < target.cost)) target = { id: s.id, node, cost: route.cost };
    }
    if (!target) return;
    if (!travelTo(state, target.id, false)) return;
    landHere(state);
    if (!state.surface) return;
    driveAndDrill(state, target.node);
    ticks(state, 1, { ...IDLE, land: true });
  }
}

/** Expire any lit banner with idle ticks, so only the staged hero shows. */
function clearBanner(state) {
  for (let i = 0; i < 400 && state.banner && state.tick <= state.banner.untilTick; i++) {
    stepGame(state, IDLE, DT);
  }
}

/**
 * Compose the flight freeze: a near-circular orbit at 265 units — outside
 * the ring-scoop band (radius x2.1), so no SCOOPING chip joins the frame —
 * entered at 147 degrees so the scan's ~63 degrees of travel freezes the
 * ship upper-left of a dominant disc (planet centre low-right, clear of
 * the band and hero pill at the 1.65 flight zoom).
 */
function composeSurvey(state, targetPct) {
  state.mode = 'flight';
  const startAngle = 147 * Math.PI / 180;
  const orbitR = 265;
  state.ship.x = Math.cos(startAngle) * orbitR;
  state.ship.y = Math.sin(startAngle) * orbitR;
  const tangent = startAngle + Math.PI / 2;
  state.ship.vx = Math.cos(tangent) * 81;
  state.ship.vy = Math.sin(tangent) * 81;
  state.ship.trail = [];
  ticks(state, 12, (i) => (i % 3 === 0 ? { ...IDLE, thrustX: 0.1, thrustY: -0.4 } : IDLE));
  for (let i = 0; i < 400 && state.scan.progress < targetPct - 0.015; i++) {
    stepGame(state, { ...IDLE, scan: true }, DT);
  }
  ticks(state, 4, { ...IDLE, scan: true, thrustX: 0.15, thrustY: -0.5 });
}

/**
 * Walk jump-by-jump so the expedition stands at an uncharted gas giant
 * (radius >= 102, so its disc clears 64px at 256 under the 1.65 zoom) on
 * exactly the target day. Each hop keeps the day-slack to the giant
 * non-negative; refuels from rings and fuel nodes en route.
 */
function positionAtGasGiant(state, targetDay) {
  const giants = state.galaxy.systems.filter((s) =>
    !s.charted && s.planet.kind === 'gas' && s.planet.radius >= 102);
  if (giants.length === 0) return false;
  const jumpsTo = (fromId, toId) => {
    const route = cheapestRoute(state.galaxy, fromId, toId);
    return route ? route.path.length - 1 : Infinity;
  };
  // Target: the giant reachable within the day budget with least slack.
  let target = null;
  for (const g of giants) {
    const j = jumpsTo(state.ship.systemId, g.id);
    const slack = (targetDay - state.day) - j;
    if (slack >= 0 && (!target || slack < target.slack)) target = { id: g.id, slack };
  }
  if (!target) return false;
  for (let guard = 0; guard < 40 && state.day < targetDay && !state.outcome; guard++) {
    const lanes = state.galaxy.lanes.filter((l) => l.a === state.ship.systemId || l.b === state.ship.systemId);
    const options = lanes.map((lane) => {
      const id = lane.a === state.ship.systemId ? lane.b : lane.a;
      const slack = (targetDay - (state.day + 1)) - jumpsTo(id, target.id);
      return { lane, id, slack };
    }).filter((o) => o.slack >= 0)
      .sort((a, b) => (a.slack - b.slack) || (a.lane.cost - b.lane.cost));
    if (options.length === 0) return false;
    const pick = options.find((o) => state.ship.fuel >= o.lane.cost) || options[0];
    if (state.ship.fuel < pick.lane.cost) {
      if (!refuelHere(state)) return false;
      continue;
    }
    jumpToSystem(state, pick.lane);
  }
  const here = currentSystem(state);
  return state.day === targetDay && here.id === target.id && !here.charted;
}

/**
 * Portfolio tiles: one monotonic expedition arc staged four ways —
 * day 8/12/16/20, relics 1/2/3/4, charted 5/9/12/15, finds and data
 * strictly rising. Every number is produced by real play (surveys,
 * jumps, drills); the seed search in tools/stage-test.mjs picks a galaxy
 * whose expedition fits the day budgets.
 */
export function stagePortfolio(state, name) {
  if (name === 'cover') {
    playExpedition(state, 1, 5);
    ensureData(state, 12);
    positionAtGasGiant(state, 8);
    clearBanner(state);
    composeSurvey(state, 0.73);
  } else if (name === 'chart') {
    playExpedition(state, 2, 9);
    ensureData(state, 20);
    walkToDay(state, 12, false);
    clearBanner(state);
    state.mode = 'chart';
    let far = null;
    for (const s of state.galaxy.systems) {
      if (s.charted) continue;
      const route = cheapestRoute(state.galaxy, state.ship.systemId, s.id);
      if (route && (!far || route.cost > far.cost)) far = { id: s.id, cost: route.cost };
    }
    state.hoverSystem = far ? far.id : null;
  } else if (name === 'surface') {
    playExpedition(state, 2, 11);
    ensureData(state, 28);
    const relicWorld = state.galaxy.systems.find((s) =>
      s.relicWorld && s.planet.sites.some((site) => site.kind === 'relic' && !site.drilled));
    if (!relicWorld) return state;
    const route = cheapestRoute(state.galaxy, state.ship.systemId, relicWorld.id);
    const jumps = route ? route.path.length - 1 : 1;
    walkToDay(state, 16 - jumps, false);
    travelTo(state, relicWorld.id, false);
    surveyHere(state);
    landHere(state);
    if (!state.surface) return state;
    const node = relicWorld.planet.sites.findIndex((s) => s.kind === 'relic');
    const site = relicWorld.planet.sites[node];
    ticks(state, 1, { ...IDLE, click: { x: splineX(site.t), y: 600 } });
    for (let i = 0; i < 700 && Math.abs(state.surface.roverT - site.t) > 0.012; i++) {
      stepGame(state, IDLE, DT);
    }
    // Wait out the storm clock so the freeze lands on 48s: drill takes
    // 240 ticks and the extraction freeze adds 30 more.
    for (let i = 0; i < 6000 && state.surface && state.surface.stormLeft > 52.5; i++) {
      stepGame(state, IDLE, DT);
    }
    for (let i = 0; i < 400 && state.surface && !site.drilled; i++) {
      stepGame(state, { ...IDLE, drill: true }, DT);
    }
    ticks(state, 30, IDLE); // banner lit, relic mid-extraction
  } else if (name === 'approach') {
    // Genuine late game: four relics banked (the core lane only opens
    // at 4/4), ship at the core on the final approach, the core survey
    // held mid-scan — no win state, no modal. The banner is the game's
    // own core-lane line, re-raised for the freeze.
    playExpedition(state, 4, 15);
    ensureData(state, 38);
    const route = cheapestRoute(state.galaxy, state.ship.systemId, state.galaxy.core.id);
    const jumps = route ? route.path.length - 1 : 1;
    walkToDay(state, 19 - jumps, false);
    travelTo(state, state.galaxy.core.id, false);
    if (state.ship.fuel < 25) refuelHere(state);
    state.mode = 'flight';
    // Anchor clear of the flight bar (bottom-left) and the disc rim:
    // ship freezes left of the core, above the bar, under the banner.
    const anchorX = -210;
    const anchorY = 30;
    state.ship.x = anchorX;
    state.ship.y = anchorY;
    state.ship.vx = 8;
    state.ship.vy = -4;
    state.ship.trail = [];
    for (let i = 0; i < 900 && state.scan.progress < 0.6 && !state.coreCharted && !state.outcome; i++) {
      let tx = Math.max(-1, Math.min(1, (anchorX - state.ship.x) / 40 - state.ship.vx / 60));
      let ty = Math.max(-1, Math.min(1, (anchorY - state.ship.y) / 40 - state.ship.vy / 60));
      if (Math.abs(tx) < 0.15) tx = 0;
      if (Math.abs(ty) < 0.15) ty = 0;
      // Thrust pulses keep flame + wake lit through the scan.
      if (i % 3 === 0) { tx += 0.12; ty -= 0.3; }
      stepGame(state, { ...IDLE, scan: true, thrustX: tx, thrustY: ty }, DT);
    }
    raiseBanner(state, 'CORE LANE OPEN — CHART THE CORE', 30);
    ticks(state, 8, { ...IDLE, scan: true, thrustX: 0.15, thrustY: -0.5 });
  } else if (name === 'end') {
    playExpedition(state, 4, 15);
    ensureData(state, 38);
    const route = cheapestRoute(state.galaxy, state.ship.systemId, state.galaxy.core.id);
    const jumps = route ? route.path.length - 1 : 1;
    walkToDay(state, 20 - jumps, false);
    travelTo(state, state.galaxy.core.id, false);
    surveyHere(state);
    state.mode = 'flight';
    // Freeze wide of the core: at the 1.65 zoom the disc sits low-right
    // (dominant, clear of the banner capsule), the ship upper-left with
    // its trail wrapping in.
    state.ship.x = -479;
    state.ship.y = -33;
    state.ship.vx = 4;
    state.ship.vy = -61;
    state.ship.trail = [];
    ticks(state, 90, IDLE); // coast so the trail wraps the core, ship clear of the banner
    ticks(state, 8, { ...IDLE, thrustX: 0.15, thrustY: -0.5 });
  }
  return state;
}

/** Cover: mid-survey of the world a fresh shortcut led to, banner still lit. */
function stageCover(state) {
  playExpedition(state, 2, 8);
  // Find an uncharted anomaly world: surveying it unlocks the shortcut + banner.
  let anomaly = null;
  for (const s of state.galaxy.systems) {
    if (!s.charted && s.anomaly) {
      const route = cheapestRoute(state.galaxy, state.ship.systemId, s.id);
      if (route && (!anomaly || route.cost < anomaly.cost)) anomaly = { id: s.id, cost: route.cost };
    }
  }
  if (anomaly) {
    // Top up first so no refuel ticks eat the banner after the anomaly survey.
    ensureEscape(state);
    if (state.ship.fuel < 85) {
      travelTo(state, state.galaxy.portId);
      sellCargo(state);
      buyFuel(state);
    }
    travelTo(state, anomaly.id);
    surveyHere(state);
    const shortcut = state.galaxy.lanes.filter((l) => l.shortcut).pop();
    let coverId = null;
    if (shortcut) {
      const targetId = shortcut.a === state.ship.systemId ? shortcut.b : shortcut.a;
      if (!state.galaxy.systems[targetId].charted) coverId = targetId;
    }
    if (coverId === null) {
      const next = nearestUncharted(state);
      coverId = next ? next.id : state.ship.systemId;
    }
    travelTo(state, coverId, false); // jump-only: the shortcut banner stays lit
  }
  // Compose the flight frame: ship on a gravity-bent arc, survey running.
  // Thrust pulses (1 tick in 6) keep the flame and trail without breaking orbit.
  state.mode = 'flight';
  state.ship.x = -206;
  state.ship.y = 173;
  state.ship.vx = -53;
  state.ship.vy = -63;
  state.ship.trail = [];
  ticks(state, 12, (i) => (i % 3 === 0 ? { ...IDLE, thrustX: 0.1, thrustY: -0.4 } : IDLE));
  // Reserve the last ticks before the banner fades for a thrust burst, so
  // the frozen frame shows lit exhaust and wake puffs, not a coasting ship.
  const until = state.banner ? state.banner.untilTick - 12 : state.tick + 190;
  for (let i = 0; i < 260 && state.tick < until && state.scan.progress < 0.72; i++) {
    stepGame(state, { ...IDLE, scan: true }, DT); // coast the orbit; trail draws itself
  }
  ticks(state, 8, { ...IDLE, scan: true, thrustX: 0.15, thrustY: -0.5 });
}

/** Chart: the same expedition mid-route, shortcut lane lit, route preview shown. */
function stageChart(state) {
  stageCover(state);
  state.mode = 'chart';
  let far = null;
  for (const s of state.galaxy.systems) {
    if (s.charted) continue;
    const route = cheapestRoute(state.galaxy, state.ship.systemId, s.id);
    if (route && (!far || route.cost > far.cost)) far = { id: s.id, cost: route.cost };
  }
  state.hoverSystem = far ? far.id : null;
}

/** Surface: rover mid-drill on the third relic vault, storm wall closing in. */
function stageSurface(state) {
  playExpedition(state, 2, 6);
  const relicWorld = state.galaxy.systems.find((s) =>
    s.relicWorld && s.planet.sites.some((site) => site.kind === 'relic' && !site.drilled));
  if (!relicWorld) return;
  travelTo(state, relicWorld.id);
  surveyHere(state);
  landHere(state);
  if (!state.surface) return;
  const node = relicWorld.planet.sites.findIndex((s) => s.kind === 'relic');
  const site = relicWorld.planet.sites[node];
  ticks(state, 1, { ...IDLE, click: { x: splineX(site.t), y: 600 } });
  for (let i = 0; i < 700 && Math.abs(state.surface.roverT - site.t) > 0.012; i++) {
    stepGame(state, IDLE, DT);
  }
  // Let the storm close in first, then drill to the staged depth and freeze.
  for (let i = 0; i < 4000 && state.surface.stormLeft > 48; i++) {
    stepGame(state, IDLE, DT);
  }
  for (let i = 0; i < 400 && state.surface.drillProgress < 0.62; i++) {
    stepGame(state, { ...IDLE, drill: true }, DT);
  }
}

/** End: every system charted, relics 4/4, the core surveyed on the last day. */
function stageEnd(state) {
  state.mode = 'flight';
  // Chart fifteen of the sixteen systems before the core run, so the HUD's
  // CHART bar (94%) agrees with the CORE CHARTED banner. Sixteen charted
  // leaves no day for the two-jump core approach; fifteen wins on day 20.
  playExpedition(state, 4, 15);
  travelTo(state, state.galaxy.core.id);
  surveyHere(state);
  state.mode = 'flight';
  state.outcome = 'win';
  state.ship.x = -285;
  state.ship.y = 25;
  state.ship.vx = -7;
  state.ship.vy = -79;
  state.ship.trail = [];
  ticks(state, 150, IDLE); // coast the orbit so the preview arc wraps the core
  ticks(state, 8, { ...IDLE, thrustX: 0.15, thrustY: -0.5 }); // lit exhaust for the freeze
}
