// HELIX DRIFT — app.js. The main loop, mode switching and the per-mode updates.
// Modes: flight (thrust + gravity + trajectory arc), chart (sector map + fuel ring + shortcut
// lane), surface (3-node spline diorama drill). Screens: title, play, paused, over, complete.
// The HUD is DOM and identical in every mode; the canvas paints the world underneath it.

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const titlePanel = document.getElementById('title-panel');
const overPanel = document.getElementById('over-panel');
const overTitle = document.getElementById('over-title');
const overLines = document.getElementById('over-lines');
const bestLine = document.getElementById('best-line');

// A ?seed= in the URL replays an exact sector; without one the sector is random.
const params = new URLSearchParams(window.location.search);
const urlSeed = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isInteger(urlSeed) ? urlSeed : Math.floor(Math.random() * 4294967296);

const MAX_FRAME = 0.25;

/** Build a fresh game from a seed. */
function createGame(seedValue) {
  const sector = new StarSystemGenerator(seedValue).generate();
  const state = new GameState();
  const ship = new ShipController();
  const rng = createRng(seedValue ^ 0x9e3779b9);
  const pools = createEntityPools();
  const g = {};
  g.sector = sector;
  g.state = state;
  g.ship = ship;
  g.rng = rng;
  g.asteroids = pools.asteroids;
  g.shards = pools.shards;
  g.fuelcells = pools.fuelcells;
  g.surfaceRig = null;
  g.surfaceWorld = null;
  g.trajectory = [];
  g.nearWorld = null;
  g.prompt = '';
  g.screen = 'title';
  g.asteroidTimer = 0.5;
  g.shardTimer = 1;
  g.fuelTimer = 4;
  g.drillTickTimer = 0;
  return g;
}

const game = createGame(seed);
const input = new InputController(canvas);
const hud = new HudController(document);
const audio = new AudioSynth();
const spaceRenderer = new SpaceRenderer(canvas);
const surfaceRenderer = new SurfaceRenderer(canvas);
const chartView = new StarChartView(canvas);
let best = readBest();

function readBest() {
  let stored = null;
  try {
    stored = window.localStorage.getItem(BEST_KEY);
  } catch {
    stored = null;
  }
  if (stored === null) return 0;
  const n = parseInt(stored, 10);
  return Number.isNaN(n) ? 0 : n;
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best survey then lasts this visit only.
  }
}

function surveyScore() {
  return game.state.ledger.score;
}

function announce(message) {
  statusEl.textContent = message;
}

// ---------- mode switching ----------

function nearestSurveyWorld() {
  const worlds = surveyWorlds(game.sector);
  let bestWorld = null;
  let bestD = Infinity;
  let i = 0;
  while (i < worlds.length) {
    const w = worlds[i];
    i++;
    if (w.charted) continue;
    const d = Math.hypot(game.ship.x - w.x, game.ship.y - w.y);
    if (d >= w.approachRadius) continue;
    if (d >= bestD) continue;
    bestD = d;
    bestWorld = w;
  }
  return bestWorld;
}

function landOn(world) {
  const rig = new SurfaceDioramaRig(game.sector, world.id);
  const landed = 'Landed on ' + world.name + ' — ' + world.kind;
  game.surfaceWorld = world;
  game.surfaceRig = rig;
  game.state.mode = 'surface';
  game.state.ledger.refuel();
  audio.land();
  game.state.log.add(game.state.elapsed, landed);
  announce('Landed on ' + world.name + '. Drill the three nodes.');
}

function liftOff() {
  const world = game.surfaceWorld;
  game.state.mode = 'flight';
  game.surfaceRig = null;
  game.surfaceWorld = null;
  // The ship just left a world: the approach-ring target is stale until the next flight
  // step recomputes it. Clear it here so a caller that checks nearWorld does not read the
  // departed world.
  game.nearWorld = null;
  game.state.ledger.refuel();
  audio.land();
  if (world) {
    const msg = 'Lifted off from ' + world.name + ' — tanks full';
    game.state.log.add(game.state.elapsed, msg);
  }
  announce('Lifted off. Tanks full.');
}

/** Request a mode: flight, chart or surface. Returns true when the switch happened. */
function requestMode(mode) {
  const state = game.state;
  if (state.mode === mode) return true;
  switch (mode) {
    case 'flight': {
      if (state.mode === 'surface') {
        if (game.surfaceWorld && !game.surfaceWorld.charted) {
          game.prompt = 'Drill all 3 nodes to chart this world before lift-off';
          return false;
        }
        liftOff();
        return true;
      }
      state.mode = 'flight';
      return true;
    }
    case 'chart': {
      state.mode = 'chart';
      return true;
    }
    case 'surface': {
      const world = nearestSurveyWorld();
      if (!world) {
        game.prompt = 'Fly into a survey world’s ring to land';
        return false;
      }
      landOn(world);
      return true;
    }
    default:
      return false;
  }
}

/** Keep the best survey score when the current one beats it. */
function recordBest() {
  const score = surveyScore();
  if (score <= best) return;
  best = score;
  saveBest(best);
}

function gameOver(reason) {
  const state = game.state;
  state.over = true;
  state.overReason = reason;
  game.screen = 'over';
  audio.over();
  recordBest();
  overTitle.textContent = reason;
  overLines.textContent = 'ORE ' + state.ledger.ore + '   DATA ' + state.ledger.data + '   BEST ' + best;
  overPanel.classList.add('show');
  announce(reason + '. Ore ' + state.ledger.ore + ', data ' + state.ledger.data + '. Best ' + best + '.');
}

function completeGame() {
  game.screen = 'complete';
  audio.complete();
  recordBest();
  const state = game.state;
  announce('Core charted. Ore ' + state.ledger.ore + ', data ' + state.ledger.data + '. Best ' + best + '.');
}

// ---------- per-mode updates ----------

/** Advance one spawn timer by dt; spawn and re-arm when it fires. Returns the new timer. */
function tickSpawner(timer, dt, interval, jitter, spawn) {
  timer -= dt;
  if (timer > 0) return timer;
  spawn();
  return timer + interval + game.rng.next() * jitter;
}

/** Advance the three spawn timers and spawn anything that is due. */
function runSpawners(dt) {
  game.asteroidTimer = tickSpawner(game.asteroidTimer, dt, ASTEROID.interval, ASTEROID.intervalJitter, spawnAsteroid);
  game.shardTimer = tickSpawner(game.shardTimer, dt, SHARD.interval, SHARD.intervalJitter, spawnShard);
  game.fuelTimer = tickSpawner(game.fuelTimer, dt, FUELCELL.interval, FUELCELL.intervalJitter, spawnFuelcell);
}

/** True when an asteroid has drifted off the playfield. */
function asteroidOutOfBounds(a) {
  if (a.x < -60) return true;
  if (a.x > FIELD.width + 60) return true;
  if (a.y < -60) return true;
  return a.y > FIELD.height + 60;
}

/** Move the asteroids and resolve ship collisions. Returns 'over' when the hull is breached. */
function runAsteroids(dt) {
  const state = game.state;
  const ship = game.ship;
  const rocks = game.asteroids;
  let i = 0;
  while (i < rocks.length) {
    const a = rocks[i];
    i++;
    if (!a.active) continue;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (asteroidOutOfBounds(a)) {
      a.active = false;
      continue;
    }
    const hit = Math.hypot(a.x - ship.x, a.y - ship.y) < a.r + SHIP.radius;
    if (!hit) continue;
    if (ship.invulnerable !== 0) continue;
    a.active = false;
    state.ledger.damage(1);
    ship.invulnerable = SHIP.invulnerable;
    audio.hit();
    if (state.ledger.hull <= 0) return 'over';
  }
  return '';
}

/** Bob the shards and collect any the ship touches. */
function runShards(dt) {
  const state = game.state;
  const ship = game.ship;
  const shards = game.shards;
  let i = 0;
  while (i < shards.length) {
    const s = shards[i];
    i++;
    if (!s.active) continue;
    s.bob += dt * 2;
    const d = Math.hypot(s.x - ship.x, s.y - ship.y);
    if (d >= SHARD.radius + SHIP.radius) continue;
    s.active = false;
    state.ledger.addData(1);
    audio.shard();
    if (state.ledger.data === 1) state.log.add(state.elapsed, 'DATA shard recovered (+1 DATA)');
    else if (state.ledger.data % 10 === 0) state.log.add(state.elapsed, 'DATA shard recovered (' + state.ledger.data + ' DATA)');
  }
}

/** Bob the fuel cells and collect any the ship touches. */
function runFuelcells(dt) {
  const state = game.state;
  const ship = game.ship;
  const cells = game.fuelcells;
  let i = 0;
  while (i < cells.length) {
    const f = cells[i];
    i++;
    if (!f.active) continue;
    f.bob += dt * 2;
    const d = Math.hypot(f.x - ship.x, f.y - ship.y);
    if (d >= FUELCELL.radius + SHIP.radius) continue;
    f.active = false;
    state.ledger.addFuel(FUEL.cell);
    audio.fuel();
    state.log.add(state.elapsed, 'Fuel cell recovered (+' + FUEL.cell + ' FUEL)');
  }
}

/** The relic: chart it on contact, opening the conduit. */
function runRelic() {
  const state = game.state;
  const ship = game.ship;
  const relic = game.sector.relic;
  if (relic.found) return;
  const d = Math.hypot(relic.x - ship.x, relic.y - ship.y);
  const reach = relic.radius + SHIP.radius;
  if (d >= reach) return;
  relic.found = true;
  game.sector.conduit.activate();
  state.progress.relicFound = true;
  state.ledger.addData(relic.data);
  audio.relic();
  state.log.add(state.elapsed, 'HELIX RELIC charted — shortcut open (+' + relic.data + ' DATA)');
}

/** The flight prompt line, from the nearest world / relic state. */
function flightPrompt() {
  const state = game.state;
  const relic = game.sector.relic;
  if (game.nearWorld) return 'PRESS [3] TO LAND ON ' + game.nearWorld.name;
  if (relic.found) {
    return state.progress.relicFound ? 'Press [R] for the relic shortcut jump' : '';
  }
  const d = Math.hypot(relic.x - game.ship.x, relic.y - game.ship.y);
  return d < 150 ? 'HELIX RELIC near — fly closer to chart it' : '';
}

/** The relic shortcut jump, shared by flight and chart mode. */
function fireShortcut(ship) {
  const target = engageRelicShortcut(game.sector, ship, game.state.progress);
  if (!target) return;
  audio.shortcut();
  game.state.log.add(game.state.elapsed, 'Shortcut jump — ' + target.name);
}

function tryShortcut(actions, ship) {
  if (!(actions & ACTION_SHORTCUT)) return;
  fireShortcut(ship);
}

function updateFlight(dt, steer, actions) {
  const state = game.state;
  const ship = game.ship;
  if (input.mouse.inside) ship.aimAt(input.mouse.x, input.mouse.y);
  const burning = ship.step(dt, steer, game.sector, true);
  const burn = burning ? SHIP.fuelBurn : 0;
  state.ledger.burnFuel(burn * dt + FUEL.drain * dt);
  if (state.ledger.fuel <= 0) {
    gameOver('OUT OF FUEL');
    return;
  }
  runSpawners(dt);
  const outcome = runAsteroids(dt);
  if (outcome === 'over') {
    gameOver('HULL BREACH');
    return;
  }
  runShards(dt);
  runFuelcells(dt);
  runRelic();
  // Approach ring + landing.
  game.nearWorld = nearestSurveyWorld();
  // Rev 5: in close-camera mode the predicted arc lifts over THESSAL's hero display
  // radius with a 4.5-unit crest — the exact value that threads the arc between the
  // hero's name tag and the disc (see flight-physics.js; probe-verified).
  const hero = game.closeFlightCam ? { thessal: THESSAL_HERO_R } : null;
  const crest = game.closeFlightCam ? 4.5 : undefined;
  game.trajectory = computeTrajectoryArc(game.sector, ship, 40, 1 / 30, hero, crest);
  // Prompt.
  game.prompt = flightPrompt();
  // Shortcut.
  tryShortcut(actions, ship);
  if (actions & ACTION_MODE_SURFACE) requestMode('surface');
  if (actions & ACTION_MODE_CHART) requestMode('chart');
}

/** The world under a chart click, if any (within its radius + 24). */
function chartClickTarget(click) {
  const worlds = game.sector.worlds;
  let hit = null;
  let hitD = Infinity;
  let i = 0;
  while (i < worlds.length) {
    const w = worlds[i];
    i++;
    const d = Math.hypot(click.x - w.x, click.y - w.y);
    if (d >= w.r + 24) continue;
    if (d >= hitD) continue;
    hitD = d;
    hit = w;
  }
  return hit;
}

function updateChart(dt, actions) {
  game.prompt = 'Click a world to read it  ·  [1] fly  ·  [3] land in a ring';
  const click = input.takeClick();
  if (click) {
    const hit = chartClickTarget(click);
    if (hit) chartView.setTarget(hit);
  }
  if (actions & ACTION_MODE_FLIGHT) requestMode('flight');
  if (actions & ACTION_MODE_SURFACE) requestMode('surface');
  tryShortcut(actions, game.ship);
}

/** The event kind of a surface-rig event string. */
function surfaceEventKind(event) {
  if (event.indexOf('drilled:') === 0) return 'drilled';
  if (event.indexOf('charted:') === 0) return 'charted';
  return event;
}

/** The relic-cache log line after a relic node is charted. */
function logRelicCache(world) {
  const state = game.state;
  if (!state.progress.relicFound) {
    state.progress.relicFound = true;
    state.log.add(state.elapsed, 'HELIX RELIC charted — shortcut open (+' + RELIC.data + ' DATA)');
    return;
  }
  const lines = {
    thessal: 'RELIC RELAY synced — conduit boosted (+' + RELIC.data + ' DATA)',
    orrok: 'CORE CIPHER unlocked — beacon locked (+' + RELIC.data + ' DATA)',
  };
  const line = lines[world.id] || 'RELIC CACHE synced — conduit boosted (+' + RELIC.data + ' DATA)';
  state.log.add(state.elapsed, line);
}

/** Handle one surface-rig event string ('drilled:', 'charted:', 'geyser', ''). */
function handleSurfaceEvent(event, rig) {
  const state = game.state;
  const kind = surfaceEventKind(event);
  switch (kind) {
    case 'drilled': {
      const idx = parseInt(event.slice(8), 10);
      const node = rig.profile.nodes[idx];
      state.ledger.addOre(node.ore);
      audio.nodeDone();
      state.log.add(state.elapsed, 'Drilled ' + node.ore + ' ' + rig.world.oreName + ' at ' + rig.world.name);
      return '';
    }
    case 'charted': {
      const idx = parseInt(event.slice(8), 10);
      const node = rig.profile.nodes[idx];
      if (node.ore > 0) state.ledger.addOre(node.ore);
      const world = rig.world;
      world.charted = true;
      state.progress.chartWorld(world.id);
      audio.nodeDone();
      state.log.add(state.elapsed, world.name + ' CHARTED — ' + world.find);
      if (node.id === 'relic') {
        // The relic cache: the first world opens the shortcut; later worlds log distinct
        // discoveries, so the log never repeats the same line across the survey.
        game.sector.relic.found = true;
        game.sector.conduit.activate();
        state.ledger.addData(RELIC.data);
        audio.relic();
        logRelicCache(world);
      }
      if (state.progress.complete) completeGame();
      return '';
    }
    case 'geyser': {
      state.ledger.damage(1);
      game.ship.invulnerable = SHIP.invulnerable;
      audio.hit();
      if (state.ledger.hull <= 0) return 'over';
      return '';
    }
    default:
      return '';
  }
}

/** Ride the rover to the drill node under a surface click, if any. */
function surfaceClickRide(click, rig) {
  const nodes = rig.profile.nodes;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const dx = Math.abs(click.x - n.x);
    if (dx >= 40) continue;
    const dy = Math.abs(click.y - rig.profile.heightAt(n.x));
    if (dy >= 60) continue;
    rig.rover.goToNode(i);
    return;
  }
}

/** The drill-tick sound while the beam is on. */
function tickDrillSound(dt, rig) {
  if (rig.rover.drillNode < 0) return;
  game.drillTickTimer -= dt;
  if (game.drillTickTimer > 0) return;
  audio.drillTick();
  game.drillTickTimer = 0.15;
}

/** The surface prompt line, from the rig state. */
function surfacePrompt(rig) {
  if (rig.world.charted) return 'NODE CHARTED — press SPACE to lift off';
  if (rig.rover.drillNode >= 0) return 'DRILLING… hold SPACE / pointer';
  return 'Click a node or press 1 / 2 / 3 to ride  ·  hold SPACE to drill';
}

function updateSurface(dt, steer, actions, drilling) {
  const state = game.state;
  const rig = game.surfaceRig;
  if (!rig) {
    state.mode = 'flight';
    return;
  }
  const event = rig.step(dt, steer.x, drilling, game.rng);
  // Drill tick sound while the beam is on.
  tickDrillSound(dt, rig);
  const outcome = handleSurfaceEvent(event, rig);
  if (outcome === 'over') {
    gameOver('HULL BREACH');
    return;
  }
  // Click a drill node to ride to it.
  const click = input.takeClick();
  if (click) surfaceClickRide(click, rig);
  // Digit keys 1/2/3 ride the rover to nodes 1/2/3; SPACE lifts off once charted.
  const rides = [
    [ACTION_MODE_FLIGHT, 0],
    [ACTION_MODE_CHART, 1],
    [ACTION_MODE_SURFACE, 2],
  ];
  for (const [action, node] of rides) {
    if (actions & action) {
      rig.rover.goToNode(node);
      break;
    }
  }
  if (actions & ACTION_CONFIRM && rig.world.charted) liftOff();
  // Prompt.
  game.prompt = surfacePrompt(rig);
}

// ---------- screens ----------

/** Hide the title and game-over panels. */
function hidePanels() {
  titlePanel.classList.remove('show');
  overPanel.classList.remove('show');
}

function startGame() {
  const fresh = createGame(seed);
  Object.assign(game, fresh);
  game.screen = 'play';
  hidePanels();
  announce('Survey launched. Chart the three worlds.');
}

function showTitle() {
  const bestText = 'BEST ' + best;
  game.screen = 'title';
  titlePanel.classList.add('show');
  bestLine.textContent = bestText;
  announce('Helix Drift. Press Space or click to launch the survey.');
}

// ---------- main loop ----------

let accumulator = 0;
let last = 0;
let paused = false;

/** Pause the game. */
function pauseGame() {
  paused = true;
  game.screen = 'paused';
  announce('Paused.');
}

/** Resume the game. */
function resumeGame() {
  paused = false;
  game.screen = 'play';
  announce('Playing.');
}

/** The title screen: the ship cruises gently across the sector on its own. */
function frameTitle(actions) {
  game.state.elapsed += STEP;
  game.ship.x += 14 * STEP;
  game.ship.angle = 0;
  if (game.ship.x > FIELD.width - 40) game.ship.x = 40;
  if (actions & ACTION_CONFIRM) startGame();
}

/** The play screen: step the simulation on the accumulator. */
function framePlay(actions) {
  if (actions & ACTION_PAUSE) {
    pauseGame();
    return;
  }
  // One-shot actions go to the first step only, so a mode switch is never applied twice.
  let stepped = false;
  while (accumulator >= STEP) {
    stepGame(stepped ? 0 : actions);
    stepped = true;
    accumulator -= STEP;
  }
}

/** The paused screen: wait for P or confirm to resume. */
function framePaused(actions) {
  accumulator = 0;
  if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) resumeGame();
}

/** The over / complete screens: wait for confirm to restart. */
function frameEnded(actions) {
  accumulator = 0;
  if (actions & ACTION_CONFIRM) startGame();
}

function frame(now) {
  // Step mode holds the loop: the simulation advances only when stepped from outside
  // (a deterministic replay driver), so the loop never races an external driver.
  if (game.stepMode) return;
  requestAnimationFrame(frame);
  if (!last) last = now;
  accumulator += Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) audio.toggleMute();
  audio.ensure();
  switch (game.screen) {
    case 'title': frameTitle(actions); break;
    case 'play': framePlay(actions); break;
    case 'paused': framePaused(actions); break;
    case 'over':
    case 'complete': frameEnded(actions); break;
  }
  drawGame();
  hud.sync(game);
  if (game.screen === 'title') drawTitleBackdrop();
}

function stepGame(actions) {
  const state = game.state;
  state.elapsed += STEP;
  const steer = input.steer();
  switch (state.mode) {
    case 'flight': updateFlight(STEP, steer, actions); break;
    case 'chart': updateChart(STEP, actions); break;
    case 'surface': updateSurface(STEP, steer, actions, input.drilling()); break;
  }
}

/** Paint the world for the current mode. */
function drawWorld(ctx, state) {
  if (state.mode === 'surface' && game.surfaceRig) {
    surfaceRenderer.draw(game);
    return;
  }
  if (state.mode === 'chart') {
    chartView.draw(ctx, game.sector, game.ship, state.ledger, state.progress, state.elapsed);
    return;
  }
  spaceRenderer.draw(game);
}

function drawGame() {
  const ctx = canvas.getContext('2d');
  const state = game.state;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  const ox = (canvas.width - FIELD.width * scale) / 2;
  const oy = (canvas.height - FIELD.height * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  drawWorld(ctx, state);
  if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(4,6,12,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.font = '26px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to resume', FIELD.width / 2, FIELD.height / 2);
  }
}

/** The title backdrop: the flight view with the ship cruising on its own. */
function drawTitleBackdrop() {
  // The flight view already draws the sector; the title panel (DOM) sits on the left.
}

// ---------- boot ----------

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(window.innerWidth * ratio);
  canvas.height = Math.round(window.innerHeight * ratio);
}

resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// HUD mode buttons (the DOM switcher mirrors keys 1/2/3).
const modeButtons = [
  ['hud-mode-flight', 'flight'],
  ['hud-mode-chart', 'chart'],
  ['hud-mode-surface', 'surface'],
];
for (const [id, mode] of modeButtons) {
  document.getElementById(id).addEventListener('click', () => {
    if (game.screen === 'play') requestMode(mode);
  });
}
document.getElementById('hud-relic').addEventListener('click', () => {
  if (game.screen === 'play') fireShortcut(game.ship);
});

showTitle();
requestAnimationFrame(frame);
