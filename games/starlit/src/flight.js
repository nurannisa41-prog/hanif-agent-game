// flight.js — system flight: thrust and drift under one dominant gravity well, the
// dotted gravity-assist trajectory preview that makes a slingshot readable, fuel
// scooping in a gas giant's ring, and jumps along chart lanes.

import { SHIP } from './config.js';
import { currentSystem, thrustAccel, logDiscovery } from './state.js';
import { checkExpeditionEnd } from './discoveries.js';

/** Gravity acceleration at a point from the system's planet (softened well). */
export function gravityAt(planet, x, y) {
  const dx = -x;
  const dy = -y;
  const r2 = dx * dx + dy * dy + SHIP.gravitySoftening;
  const r = Math.sqrt(r2);
  const g = SHIP.gravityMu / (r2 * r);
  return { ax: dx * g, ay: dy * g };
}

/** Advance the ship one fixed tick under thrust input {x, y} in -1..1. */
export function stepShip(state, input, dt) {
  const ship = state.ship;
  const system = currentSystem(state);
  const planet = system.planet;

  const g = gravityAt(planet, ship.x, ship.y);
  let ax = g.ax;
  let ay = g.ay;
  const thrusting = (input.x !== 0 || input.y !== 0) && ship.fuel > 0;
  if (thrusting) {
    const len = Math.hypot(input.x, input.y) || 1;
    const accel = thrustAccel(state);
    ax += (input.x / len) * accel;
    ay += (input.y / len) * accel;
    ship.angle = Math.atan2(input.y, input.x);
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelPerThrustSecond * dt);
  }
  ship.thrusting = thrusting;

  ship.vx += ax * dt;
  ship.vy += ay * dt;
  const dragK = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragK;
  ship.vy *= dragK;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  if (!thrusting && speed > 4) ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Engine trail: the last positions, drawn as a fading ribbon.
  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > SHIP.trailLength) ship.trail.shift();

  // Touching the planet at speed costs hull; a gentle touch just stops the ship.
  const dist = Math.hypot(ship.x, ship.y);
  const surfaceDist = planet.radius + 10;
  if (dist < surfaceDist) {
    const nx = ship.x / (dist || 1);
    const ny = ship.y / (dist || 1);
    ship.x = nx * surfaceDist;
    ship.y = ny * surfaceDist;
    const inward = -(ship.vx * nx + ship.vy * ny);
    if (inward > 55) {
      ship.hull -= Math.round((inward - 55) / 4);
      logDiscovery(state, 'Hard contact — hull ' + Math.max(0, Math.round(ship.hull)), 'warn');
      checkExpeditionEnd(state);
    }
    const vn = ship.vx * nx + ship.vy * ny;
    ship.vx -= vn * nx;
    ship.vy -= vn * ny;
  }

  // Fuel scoop: skim a gas giant's ring band to refill slowly.
  ship.scooping = false;
  if (planet.ring && dist > planet.radius * 1.35 && dist < planet.radius * 2.1 && ship.fuel < ship.fuelMax) {
    ship.fuel = Math.min(ship.fuelMax, ship.fuel + SHIP.scoopRate * dt);
    ship.scooping = true;
  }

  // Soft world bounds keep the ship in the system.
  const bound = 760;
  ship.x = Math.max(-bound, Math.min(bound, ship.x));
  ship.y = Math.max(-560, Math.min(560, ship.y));
}

/**
 * Predict the coasting trajectory: integrate gravity alone from the ship's current
 * state. The dotted arc bends around the planet — a visible gravity assist.
 * Returns points plus whether the path strikes the planet.
 */
export function predictTrajectory(state) {
  const ship = state.ship;
  const planet = currentSystem(state).planet;
  const points = [];
  let x = ship.x;
  let y = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;
  const dt = 1 / 30;
  let impact = false;
  for (let i = 0; i < 210; i++) {
    const g = gravityAt(planet, x, y);
    vx += g.ax * dt;
    vy += g.ay * dt;
    x += vx * dt;
    y += vy * dt;
    if (i % 3 === 0) points.push({ x, y });
    if (Math.hypot(x, y) < planet.radius + 8) { impact = true; break; }
    if (Math.abs(x) > 780 || Math.abs(y) > 580) break;
  }
  return { points, impact };
}

/** Can the ship land right now? Close to the planet and slow enough. */
export function canLand(state) {
  const ship = state.ship;
  const planet = currentSystem(state).planet;
  const dist = Math.hypot(ship.x, ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  return dist < planet.radius + SHIP.landRange && speed < SHIP.landMaxSpeed;
}

/** Jump along a lane to another system: fuel and a day are spent, flight resumes. */
export function jumpToSystem(state, lane) {
  const ship = state.ship;
  if (ship.fuel < lane.cost) return false;
  const targetId = lane.a === ship.systemId ? lane.b : lane.a;
  ship.fuel -= lane.cost;
  ship.systemId = targetId;
  state.day += 1;
  state.stats.jumps += 1;
  ship.x = -430;
  ship.y = 150;
  ship.vx = 26;
  ship.vy = -8;
  ship.trail = [];
  state.scan.active = false;
  state.scan.progress = 0;
  state.mode = 'flight';
  const system = currentSystem(state);
  logDiscovery(state, 'Jumped to ' + system.name + ' (−' + lane.cost + ' fuel)', 'info');
  checkExpeditionEnd(state);
  return true;
}

/** Stranded check: no affordable lane and no way to gain fuel in this system. */
export function checkStranded(state) {
  const ship = state.ship;
  const system = currentSystem(state);
  const lanes = state.galaxy.lanes.filter((l) => l.a === ship.systemId || l.b === ship.systemId);
  if (lanes.length === 0) return false;
  const cheapest = Math.min(...lanes.map((l) => l.cost));
  if (ship.fuel >= cheapest) return false;
  if (system.planet.ring) return false; // scoop the ring
  if (system.planet.sites.some((s) => s.kind === 'fuel' && !s.drilled)) return false;
  return true;
}
