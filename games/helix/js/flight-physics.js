// Flight physics: the ship's thrust and damped inertia, the predicted trajectory arc (bent by
// gravity wells), and the relic shortcut jump. Pure functions of state — no drawing here.

/** The ship: position, velocity, facing angle and invulnerability timer. */
class ShipController {
  constructor() {
    this.reset(110, 380);
  }
  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = -Math.PI / 2;
    this.invulnerable = 0;
    this.thrusting = false;
  }
  /** Gravity from every gravity well, as an acceleration vector at (x, y). */
  static gravityAt(sector, x, y) {
    let gx = 0;
    let gy = 0;
    for (const w of sector.worlds) {
      if (!w.gravity) continue;
      const dx = w.x - x;
      const dy = w.y - y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2);
      if (d < w.r + 4 || d > 420) continue;
      const a = GRAVITY / Math.max(d2, 900);
      gx += (dx / d) * a;
      gy += (dy / d) * a;
    }
    return { x: gx, y: gy };
  }
  /** One fixed step: thrust, gravity, damping, clamping to the sector. */
  step(dt, steer, sector, burningFuel) {
    const ax = steer.x * SHIP.thrust;
    const ay = steer.y * SHIP.thrust;
    this.thrusting = ax !== 0 || ay !== 0;
    const g = ShipController.gravityAt(sector, this.x, this.y);
    this.vx += (ax + g.x) * dt;
    this.vy += (ay + g.y) * dt;
    this.vx *= SHIP.damp;
    this.vy *= SHIP.damp;
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > SHIP.maxSpeed) {
      this.vx = (this.vx / speed) * SHIP.maxSpeed;
      this.vy = (this.vy / speed) * SHIP.maxSpeed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    // Soft walls: the sector edge pushes the ship back in. Y first, then X — the two axes
    // are independent, so the order does not change the result.
    if (this.y < 54) { this.y = 54; this.vy = Math.abs(this.vy) * 0.5; }
    if (this.y > FIELD.height - 20) { this.y = FIELD.height - 20; this.vy = -Math.abs(this.vy) * 0.5; }
    if (this.x < 20) { this.x = 20; this.vx = Math.abs(this.vx) * 0.5; }
    if (this.x > FIELD.width - 20) { this.x = FIELD.width - 20; this.vx = -Math.abs(this.vx) * 0.5; }
    // Face the velocity when moving; face the mouse when the mouse aims (set by the caller).
    if (speed > 24) this.angle = Math.atan2(this.vy, this.vx);
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt);
    return this.thrusting && burningFuel;
  }
  /** Aim the nose at a point (mouse aim). */
  aimAt(x, y) {
    this.angle = Math.atan2(y - this.y, x - this.x);
  }
}

/** Lift one predicted point over a gravity well's limb: a smooth cosine bump centred on the
 *  world, so the arc reads as a gravity-assist slingshot instead of a line through the planet.
 *  `limb` is the display radius when the caller supplies one (Rev 5 hero), else the physics
 *  radius. `margin` is how far above the limb the arc crests. Returns the lifted y. */
function liftOverLimb(x, y, w, limb, margin) {
  const dx = Math.abs(x - w.x);
  const span = limb + 34;
  if (dx >= span) return y;
  const limbTop = w.y - limb - margin;
  if (y <= limbTop) return y;
  const fall = Math.cos((dx / span) * Math.PI / 2);
  return y - (y - limbTop) * fall;
}

/**
 * The predicted trajectory arc: simulate the ship forward with its current velocity plus
 * gravity, and return the dotted path. The arc bends around gravity wells, so the pilot can
 * see a slingshot before committing.
 * `liftRadii` (optional, id -> radius) lets a caller lift the arc over a world's DISPLAY
 * radius instead of its physics radius — the close flight camera draws THESSAL at a hero
 * display radius, and the arc must slingshot over the hero's limb, not through its face.
 * Ship motion is untouched: this only shapes the predicted-path drawing.
 * `liftMargin` (optional, world units, default 8) is how far above a world's limb the arc
 * crests. The close camera's hero lift passes 4.5 — a precise value, not a guess: the
 * hero's name tag sits 12 units above the display limb and the arc dots (radius 3) must
 * thread the band between the tag's box bottom (limb − 8.85) and the disc top (limb).
 * Margin 8 put the crest at limb − 8, grazing the tag; margin 18 lifted the crest into
 * the tag itself. Margin 4.5 clamps the crest at limb − 4.5, clearing the tag box by
 * ~2.3 screen px and the disc by ~2.6 (probe-verified); the glyphs themselves clear
 * by ~7.7 px, since caps text has no descenders.
 */
function computeTrajectoryArc(sector, ship, steps, dt, liftRadii, liftMargin) {
  const points = [];
  let x = ship.x;
  let y = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;
  const margin = liftMargin || 8;
  let i = 0;
  while (i < steps) {
    const g = ShipController.gravityAt(sector, x, y);
    vx += g.x * dt;
    vy += g.y * dt;
    vx *= SHIP.damp;
    vy *= SHIP.damp;
    x += vx * dt;
    y += vy * dt;
    if (x < 0 || x > FIELD.width || y < 0 || y > FIELD.height) break;
    // Route the predicted path over gravity wells: a point that would pierce a planet's
    // disc is lifted to just above its limb on a smooth cosine bump centred on the world.
    // The limb used is the DISPLAY radius when the caller supplies one (Rev 5 hero).
    let py = y;
    for (const w of sector.worlds) {
      if (!w.gravity) continue;
      const lr = (liftRadii && liftRadii[w.id]) || w.r;
      py = liftOverLimb(x, py, w, lr, margin);
    }
    points.push({ x, y: py });
    i++;
  }
  return points;
}

/**
 * The relic shortcut: once the relic is found, jump the ship along the conduit to the next
 * uncharted survey world (or the Core when all three are charted). Returns the world jumped to,
 * or null when the shortcut is not open.
 */
function engageRelicShortcut(sector, ship, progress) {
  if (!progress.relicFound) return null;
  const targets = surveyWorlds(sector).filter((w) => !w.charted);
  let target = null;
  if (targets.length > 0) {
    // The nearest uncharted survey world ahead of the ship.
    let bestD = Infinity;
    for (const w of targets) {
      const d = Math.hypot(w.x - ship.x, w.y - ship.y);
      if (d < bestD) {
        bestD = d;
        target = w;
      }
    }
  } else {
    target = findWorld(sector, 'core');
  }
  if (!target) return null;
  ship.x = target.x - target.r - 70;
  ship.y = target.y;
  ship.vx = 0;
  ship.vy = 0;
  return target;
}
