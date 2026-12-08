// The surface diorama: the rover, the spline walker and the drill. The rover rides the terrain
// spline through three drill nodes; drilling is a timed harmonic beam with sparks. No drawing
// here — the rig is pure state and rules; renderer-surface.js paints it.

/** Clamp a value into [lo, hi]. */
function clampTo(v, lo, hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

/** The rover on the spline: position along the terrain, tilt from the tangent, drill state. */
class RoverSplineWalker {
  constructor(profile) {
    this.profile = profile;
    this.x = 120;
    this.targetX = 120;
    this.drilling = false;
    this.drillNode = -1;
  }
  reset() {
    this.x = 120;
    this.targetX = 120;
    this.drilling = false;
    this.drillNode = -1;
  }
  /** Ride toward a node (click or press 1/2/3). */
  goToNode(index) {
    const node = this.profile.nodes[index];
    if (node) this.targetX = node.x;
  }
  /** One fixed step: ease toward the target along the spline. */
  step(dt, steerX) {
    const lo = 60;
    const hi = FIELD.width - 60;
    if (steerX !== 0) this.targetX = clampTo(this.x + steerX * ROVER.speed * dt * 2, lo, hi);
    const dx = this.targetX - this.x;
    const maxMove = ROVER.speed * dt;
    const next = this.x + clampTo(dx, -maxMove, maxMove);
    this.x = clampTo(next, lo, hi);
  }
  get y() {
    return this.profile.heightAt(this.x);
  }
  get angle() {
    return this.profile.angleAt(this.x);
  }
  /** The node under the rover, if any (within drill reach). */
  nodeInReach() {
    const nodes = this.profile.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!n.done && Math.abs(this.x - n.x) < 34) return i;
    }
    return -1;
  }
}

/** The drill: a timed beam. Hold to drill; a node is spent when its progress reaches 1. */
class DrillNodeController {
  constructor(profile) {
    this.profile = profile;
  }
  reset() {
    const nodes = this.profile.nodes;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].done = false;
      nodes[i].progress = 0;
    }
  }
  /**
   * One fixed step. Returns the node index that finished this step, or -1. `drilling` is true
   * while the drill key (or pointer) is held.
   */
  step(dt, rover, drilling) {
    const idx = rover.nodeInReach();
    rover.drillNode = idx;
    if (!drilling) return -1;
    if (idx < 0) return -1;
    const node = this.profile.nodes[idx];
    node.progress += dt / ROVER.drillSeconds;
    if (node.progress < 1) return -1;
    node.progress = 1;
    node.done = true;
    // The node is spent: the rover is no longer drilling it. Clear the flag here so a
    // reader never sees a stale "drilling" state on a finished node.
    rover.drillNode = -1;
    return idx;
  }
  get doneCount() {
    let count = 0;
    const nodes = this.profile.nodes;
    for (let i = 0; i < nodes.length; i++) {
      if (nodes[i].done) count++;
    }
    return count;
  }
  get total() {
    return this.profile.nodes.length;
  }
}

/**
 * The diorama rig: one surface (a survey world), its rover, its drill and its geysers. The rig
 * owns the surface rules; the app owns the mode switch.
 */
class SurfaceDioramaRig {
  constructor(sector, worldId) {
    this.sector = sector;
    this.worldId = worldId;
    this.world = findWorld(sector, worldId);
    this.profile = sector.profiles[worldId];
    this.rover = new RoverSplineWalker(this.profile);
    this.drill = new DrillNodeController(this.profile);
    this.strata = STRATA[worldId];
    this.geyserHits = 0;
  }
  reset() {
    this.rover.reset();
    this.drill.reset();
    const geysers = this.profile.geysers;
    for (let i = 0; i < geysers.length; i++) {
      geysers[i].phase = 'idle';
      geysers[i].phaseT = 0;
      geysers[i].timer = 2;
    }
    this.geyserHits = 0;
  }
  /** One geyser's phase step. Returns 'geyser' when the rover is caught in an eruption. */
  stepGeyser(g, dt, rng) {
    g.timer -= dt;
    if (g.phase === 'idle') {
      if (g.timer > 0) return '';
      g.phase = 'warn';
      g.phaseT = 1;
      return '';
    }
    if (g.phase === 'warn') {
      g.phaseT -= dt;
      if (g.phaseT > 0) return '';
      g.phase = 'erupt';
      g.phaseT = 1.2;
      return '';
    }
    // Erupting.
    g.phaseT -= dt;
    if (Math.abs(this.rover.x - g.x) < 26) {
      this.geyserHits += 1;
      g.phase = 'idle';
      g.timer = 5 + rng.next() * 2;
      return 'geyser';
    }
    if (g.phaseT <= 0) {
      g.phase = 'idle';
      g.timer = 5 + rng.next() * 2;
    }
    return '';
  }
  /**
   * One fixed step. Returns an event string: 'drilled' (with node index), 'geyser' (rover hit),
   * 'charted' (all nodes done), or ''.
   */
  step(dt, steerX, drilling, rng) {
    this.rover.step(dt, steerX);
    // Geysers cycle: idle, warning steam, eruption.
    const geysers = this.profile.geysers;
    for (let i = 0; i < geysers.length; i++) {
      const hit = this.stepGeyser(geysers[i], dt, rng);
      if (hit) return hit;
    }
    const finished = this.drill.step(dt, this.rover, drilling);
    if (finished < 0) return '';
    if (this.drill.doneCount === this.drill.total) return 'charted:' + finished;
    return 'drilled:' + finished;
  }
}
