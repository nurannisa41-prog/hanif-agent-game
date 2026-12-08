// Sector entities: the drifting hazards and pickups of the flight view — asteroids, data
// shards and fuel cells. Fixed pools: the game never allocates after boot. The spawners read
// the live game (sector, ship, rng) so every spawn is a function of real state.

/** Fixed pools: the game never allocates after boot. */
const ASTEROID_POOL = 20;
const SHARD_POOL = 14;
const FUELCELL_POOL = 5;

/** Build one fixed pool of inactive slots, each shaped by `make`. */
function buildPool(count, make) {
  const pool = [];
  let i = 0;
  while (i < count) {
    pool.push(make());
    i++;
  }
  return pool;
}

/** Build the three fixed entity pools (inactive slots, filled in as the survey runs). */
function createEntityPools() {
  const asteroids = buildPool(ASTEROID_POOL, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, spin: 0, rot: 0 }));
  const shards = buildPool(SHARD_POOL, () => ({ active: false, x: 0, y: 0, bob: 0 }));
  const fuelcells = buildPool(FUELCELL_POOL, () => ({ active: false, x: 0, y: 0, bob: 0 }));
  return { asteroids, shards, fuelcells };
}

/** The first free slot in a pool, or null when it is full. */
function freeSlot(pool) {
  return pool.find((slot) => !slot.active) || null;
}

/** A spawn point on one edge of the field, from an edge index (0 left, 1 right, 2 top, 3 bottom). */
function edgeSpawn(edge, rng) {
  if (edge === 0) return { x: -30, y: rng.range(0, FIELD.height) };
  if (edge === 1) return { x: FIELD.width + 30, y: rng.range(0, FIELD.height) };
  if (edge === 2) return { x: rng.range(0, FIELD.width), y: -30 };
  return { x: rng.range(0, FIELD.width), y: FIELD.height + 30 };
}

/** An asteroid drifts in from an edge, aimed roughly at the ship. */
function spawnAsteroid() {
  const a = freeSlot(game.asteroids);
  if (!a) return;
  const edge = game.rng.int(0, 3);
  const pos = edgeSpawn(edge, game.rng);
  a.active = true;
  a.x = pos.x;
  a.y = pos.y;
  const tx = game.ship.x;
  const ty = game.ship.y;
  const d = Math.hypot(tx - pos.x, ty - pos.y) || 1;
  const sp = ASTEROID.speed + game.rng.range(0, ASTEROID.speedJitter);
  a.vx = ((tx - pos.x) / d) * sp + game.rng.range(-30, 30);
  a.vy = ((ty - pos.y) / d) * sp + game.rng.range(-30, 30);
  a.r = ASTEROID.minRadius + game.rng.next() * (ASTEROID.maxRadius - ASTEROID.minRadius);
  a.spin = game.rng.range(-1.2, 1.2);
  a.rot = game.rng.range(0, Math.PI * 2);
}

/** A random point inside the sector, inset from the edges (for pickups). */
function pickupPoint(rng) {
  return {
    x: rng.range(60, FIELD.width - 60),
    y: rng.range(70, FIELD.height - 60),
  };
}

/** A data shard appears somewhere in the sector. */
function spawnShard() {
  const s = freeSlot(game.shards);
  if (!s) return;
  const p = pickupPoint(game.rng);
  s.active = true;
  s.x = p.x;
  s.y = p.y;
  s.bob = game.rng.range(0, Math.PI * 2);
}

/** A fuel cell appears somewhere in the sector. */
function spawnFuelcell() {
  const f = freeSlot(game.fuelcells);
  if (!f) return;
  const p = pickupPoint(game.rng);
  f.active = true;
  f.x = p.x;
  f.y = p.y;
  f.bob = game.rng.range(0, Math.PI * 2);
}
