// galaxy.js — generates the star chart STARLIT SURVEY is played on: 16 named systems
// joined by fuel-costed jump lanes, one dominant planet per system with drill sites on
// its surface, four relic worlds in the outer reach, and the locked core beyond them.
// Also answers route questions (lane cost, cheapest path) for the chart screen.

import { mulberry32, rngFor, rngInt, rngPick, rngRange } from './rng.js';
import { EXPEDITION } from './config.js';

const NAME_HEADS = ['Vess', 'Ond', 'Kar', 'Thal', 'Mir', 'Sol', 'Aev', 'Rhu', 'Cal', 'Nim', 'Ost', 'Yar', 'Bel', 'Fen', 'Ith', 'Sar'];
const NAME_TAILS = ['kar', 'ine', 'ath', 'ora', 'une', 'esh', 'ova', 'il', 'ara', 'oth', 'ia', 'ek'];
const NAME_SUFFIX = ['', '', ' Reach', ' Deep', ' Verge', ' Hollow', ' Drift', ' Shoal'];
const PLANET_KINDS = ['rocky', 'gas', 'ice', 'ocean', 'lava'];
const SITE_KINDS = ['fuel', 'ore', 'data'];

/** Invent a system name from syllables, e.g. "Vesskar Reach". */
export function nameSystem(rng) {
  return rngPick(rng, NAME_HEADS) + rngPick(rng, NAME_TAILS) + rngPick(rng, NAME_SUFFIX);
}

/** Short descriptor for a planet kind, used in log entries and chart labels. */
export function kindWord(kind) {
  return kind === 'gas' ? 'gas giant' : kind;
}

/** Fuel cost of a lane between two chart points: distance makes routes decisions. */
export function laneCost(a, b) {
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return Math.max(6, Math.round(d / 26) + 4);
}

/** Build one planet: kind, size, art seed, and its three surface drill sites. */
function makePlanet(rng, systemName, isRelicWorld) {
  const kind = rngPick(rng, PLANET_KINDS);
  const sites = [];
  const siteKinds = isRelicWorld
    ? ['ore', 'relic', 'fuel']
    : [rngPick(rng, SITE_KINDS), rngPick(rng, SITE_KINDS), rngPick(rng, SITE_KINDS)];
  // The third site sits at t 0.692 (x≈840), left of the discovery-log
  // panel, so its icon, stem and label never slide behind the log.
  for (let i = 0; i < 3; i++) {
    sites.push({ kind: siteKinds[i], t: [0.24, 0.54, 0.692][i], drilled: false });
  }
  return {
    name: systemName.replace(/ (Reach|Deep|Verge|Hollow|Drift|Shoal)$/, '') + ' Prime',
    kind,
    radius: kind === 'gas' ? rngInt(rng, 96, 118) : rngInt(rng, 62, 88),
    ring: kind === 'gas',
    artSeed: rngInt(rng, 1, 1 << 30),
    moons: rngInt(rng, 0, 2),
    sites,
  };
}

/**
 * Generate the whole galaxy from a seed. Systems sit in a loose spiral from Port
 * Meridian; lanes join near neighbours and a spanning tree guarantees every system
 * is reachable. Four outer systems hide relics; the core waits beyond them.
 */
export function generateGalaxy(seed) {
  const rng = mulberry32(seed);
  const systems = [];
  const count = EXPEDITION.systemCount;

  systems.push({
    id: 0, name: 'Port Meridian', x: 150, y: 430, isPort: true,
    planet: makePlanet(rng, 'Meridian', false), charted: true, relicWorld: false, anomaly: false,
  });
  for (let i = 1; i < count; i++) {
    const angle = (i / count) * Math.PI * 3.4 + rngRange(rng, -0.3, 0.3);
    const radius = 120 + (i / count) * 560 + rngRange(rng, -40, 40);
    const x = Math.round(640 + Math.cos(angle) * radius * 0.92);
    const y = Math.round(420 + Math.sin(angle) * radius * 0.52);
    systems.push({
      id: i, name: nameSystem(rng), x, y, isPort: false,
      planet: null, charted: false, relicWorld: false, anomaly: false,
    });
  }

  // Four relic worlds: the systems farthest from port, spread around the rim.
  const byDistance = systems.slice(1).sort((a, b) =>
    Math.hypot(b.x - 150, b.y - 430) - Math.hypot(a.x - 150, a.y - 430));
  const relicIds = [byDistance[0], byDistance[2], byDistance[4], byDistance[6]].map((s) => s.id);
  for (const s of systems) {
    if (s.id === 0) continue;
    s.relicWorld = relicIds.includes(s.id);
    s.anomaly = !s.relicWorld && rng() < 0.4;
    s.planet = makePlanet(rng, s.name, s.relicWorld);
  }

  // Lanes: each system to its two nearest neighbours, plus a spanning tree.
  const laneKeys = new Set();
  const lanes = [];
  const addLane = (a, b) => {
    const key = a < b ? a + '-' + b : b + '-' + a;
    if (a === b || laneKeys.has(key)) return;
    laneKeys.add(key);
    lanes.push({ a: Math.min(a, b), b: Math.max(a, b), cost: laneCost(systems[a], systems[b]), shortcut: false });
  };
  for (const s of systems) {
    const near = systems.filter((o) => o.id !== s.id)
      .sort((p, q) => Math.hypot(p.x - s.x, p.y - s.y) - Math.hypot(q.x - s.x, q.y - s.y));
    addLane(s.id, near[0].id);
    addLane(s.id, near[1].id);
    addLane(s.id, near[2].id);
  }
  const reached = new Set([0]);
  while (reached.size < count) {
    let best = null;
    for (const a of reached) {
      for (const s of systems) {
        if (reached.has(s.id)) continue;
        const d = Math.hypot(systems[a].x - s.x, systems[a].y - s.y);
        if (!best || d < best.d) best = { a, b: s.id, d };
      }
    }
    addLane(best.a, best.b);
    reached.add(best.b);
  }

  const core = {
    id: count, name: 'The Hollow Core', x: 640, y: 120, isPort: false, isCore: true,
    planet: makePlanet(rngFor(seed, 'core'), 'Core', false),
    charted: false, relicWorld: false, anomaly: false,
  };
  core.planet.name = 'Core Prime';
  core.planet.kind = 'lava';
  core.planet.radius = 104;

  return { systems, lanes, core, portId: 0 };
}

/** All lanes touching a system (normal lanes plus unlocked shortcuts). */
export function lanesFrom(galaxy, systemId) {
  return galaxy.lanes.filter((l) => l.a === systemId || l.b === systemId);
}

/** The other end of a lane. */
export function laneOther(lane, systemId) {
  return lane.a === systemId ? lane.b : lane.a;
}

/** Cheapest fuel route between two systems (Dijkstra over lanes). */
export function cheapestRoute(galaxy, fromId, toId) {
  const dist = new Map([[fromId, 0]]);
  const prev = new Map();
  const open = new Set([fromId]);
  while (open.size > 0) {
    let current = null;
    let best = Infinity;
    for (const id of open) {
      if (dist.get(id) < best) { best = dist.get(id); current = id; }
    }
    open.delete(current);
    if (current === toId) break;
    for (const lane of lanesFrom(galaxy, current)) {
      const next = laneOther(lane, current);
      const nd = best + lane.cost;
      if (nd < (dist.get(next) ?? Infinity)) {
        dist.set(next, nd);
        prev.set(next, current);
        open.add(next);
      }
    }
  }
  if (!dist.has(toId)) return null;
  const path = [toId];
  while (path[0] !== fromId) path.unshift(prev.get(path[0]));
  return { cost: dist.get(toId), path };
}
