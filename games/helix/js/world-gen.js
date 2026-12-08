// World generation: the sector, its worlds, the relic conduit and the surface-diomara spline.
// One seed builds one sector, so the same seed always builds the same sector.

// Quadratic Bezier midpoint weights: blend three values with weights 1/4, 1/2, 1/4.
function blend3(a, b, c) {
  return 0.25 * a + 0.5 * b + 0.25 * c;
}

// One Catmull-Rom segment, evaluated by Horner's rule on the four control heights.
function catmullValue(y0, y1, y2, y3, t) {
  const a = 2 * y1;
  const b = y2 - y0;
  const c = 2 * y0 - 5 * y1 + 4 * y2 - y3;
  const d = y3 - y0 + 3 * (y1 - y2);
  return 0.5 * (a + t * (b + t * (c + t * d)));
}

// Three drill nodes along the spline, at fixed stations with a seeded wobble.
function buildNodes(rng, base) {
  const nodes = [];
  const lift = [-20, 46, -20];
  for (let i = 0; i < DRILL_NODES.length; i++) {
    const def = DRILL_NODES[i];
    const x = 420 * i + 220 + rng.range(-30, 30);
    const y = base + lift[i] + rng.range(-12, 12);
    nodes.push({ id: def.id, name: def.name, kind: def.kind, ore: def.ore, x, y, done: false, progress: 0 });
  }
  return nodes;
}

// Control points for the terrain curve (the spline passes through the nodes).
function buildControls(nodes, base) {
  const ends = [{ x: 40, y: base + 10 }, { x: 1240, y: base - 6 }];
  const mids = nodes.map((n) => ({ x: n.x, y: n.y }));
  return [ends[0], ...mids, ends[1]];
}

// Geysers: two hazards between the nodes.
function buildGeysers(rng) {
  const spots = [430, 850];
  const bases = [2, 3];
  const geysers = [];
  for (let k = 0; k < spots.length; k++) {
    geysers.push({
      x: spots[k] + rng.range(-20, 20),
      timer: bases[k] + rng.range(0, 3),
      phase: 'idle',
      phaseT: 0,
    });
  }
  return geysers;
}

// One world on the chart: a fixed body with a gravity well, a charted ring and a survey flag.
class PlanetBody {
  constructor(def) {
    for (const [key, value] of Object.entries(def)) this[key] = value;
    this.charted = false;
    this.find = def.find || '';
    this.oreName = def.oreName || '';
  }
  // The approach ring radius: close enough to land (survey worlds) or to read the readout.
  get approachRadius() {
    return this.r + 46;
  }
}

// The Ancient Phase Conduit (Relic Shortcut): a dashed slipway from the outer survey worlds
// through the Relic to the Core. Solid gold once the relic is found.
class RelicConduit {
  constructor() {
    this.points = [];
    for (const p of CONDUIT_POINTS) this.points.push({ x: p.x, y: p.y });
    this.active = false;
  }
  activate() {
    this.active = true;
  }
  // The conduit's midpoint, for the label.
  midpoint() {
    const xs = this.points.map((p) => p.x);
    const ys = this.points.map((p) => p.y);
    return { x: blend3(xs[0], xs[1], xs[2]), y: blend3(ys[0], ys[1], ys[2]) };
  }
}

// The surface diorama's terrain spline: a Catmull-Rom curve through three drill nodes, with
// three geological strata stacked under it. One profile per survey world.
class SplineProfile {
  constructor(worldId, rng) {
    this.worldId = worldId;
    const base = 300;
    this.nodes = buildNodes(rng, base);
    this.controls = buildControls(this.nodes, base);
    this.geysers = buildGeysers(rng);
  }
  // Sample the terrain height at x (Catmull-Rom through the control points).
  heightAt(x) {
    const pts = this.controls;
    const last = pts.length - 1;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[last].x) return pts[last].y;
    let s = last - 1;
    for (let k = 0; k < last; k++) {
      if (pts[k + 1].x >= x) { s = k; break; }
    }
    const i0 = Math.max(0, s - 1);
    const i3 = Math.min(last, s + 2);
    const span = pts[s + 1].x - pts[s].x;
    const t = (x - pts[s].x) / (span || 1);
    return catmullValue(pts[i0].y, pts[s].y, pts[s + 1].y, pts[i3].y, t);
  }
  // The spline tangent angle at x, for the rover's tilt.
  angleAt(x) {
    const left = Math.max(0, x - 8);
    const right = Math.min(FIELD.width, x + 8);
    const rise = this.heightAt(right) - this.heightAt(left);
    return Math.atan2(rise, 16);
  }
}

// Build the starfield: fixed stars from a seeded generator, so the same seed always builds
// the same sky.
function buildStars(rng) {
  const stars = [];
  for (let i = 0; i < 150; i++) {
    const x = rng.range(0, FIELD.width);
    const y = rng.range(0, FIELD.height);
    const r = rng.next() * 1.6 + 0.6;
    const tw = rng.range(0, 2 * Math.PI);
    stars.push({ x, y, r, tw });
  }
  return stars;
}

// Builds the whole sector from a seed: worlds, the relic, the conduit, the starfield and the
// surface profiles for the three survey worlds.
class StarSystemGenerator {
  constructor(seed) {
    this.seed = seed;
    this.rng = createRng(seed);
  }
  generate() {
    const worlds = [];
    for (const def of WORLDS) worlds.push(new PlanetBody(def));
    const relic = {
      x: RELIC.x,
      y: RELIC.y,
      radius: RELIC.radius,
      data: RELIC.data,
      found: false,
    };
    const conduit = new RelicConduit();
    const stars = buildStars(this.rng);
    const profiles = {};
    const ids = ['velmira', 'thessal', 'orrok'];
    for (const id of ids) profiles[id] = new SplineProfile(id, this.rng);
    return { worlds, relic, conduit, stars, profiles, seed: this.seed };
  }
}

// Find a world by id in a generated sector.
function findWorld(sector, id) {
  for (const world of sector.worlds) {
    if (world.id === id) return world;
  }
  return null;
}

// The survey worlds only, in chart order.
function surveyWorlds(sector) {
  const out = [];
  for (const world of sector.worlds) {
    if (world.survey) out.push(world);
  }
  return out;
}
