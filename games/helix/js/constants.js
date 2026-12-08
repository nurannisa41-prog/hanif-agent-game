// HELIX DRIFT — Survey of the Kestrel Reach. Tuning tables, sector map, strata palettes and
// relic-shortcut rules in one place. The playfield is a fixed 1280x480 logical area; the
// renderer scales it to the window, so no rule below depends on the screen size. All art is
// drawn in code (no image files, no network, no fonts to fetch).

const FIELD = { height: 480, width: 1280 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
const STEP = 1 / 60;

/**
 * Build one world entry. Positional arguments keep the table compact; the builder returns
 * the same shape the sector generator reads (id, name, kind, position, radius, colours,
 * gravity, survey flag, and the survey-only find/oreName, defaulted to empty strings).
 */
function world(id, x, y, r, name, kind, color, dark, gravity, survey, find, oreName) {
  const entry = { id, x, y, r, name, kind, color, dark, gravity, survey };
  if (find) entry.find = find;
  if (oreName) entry.oreName = oreName;
  return entry;
}

/** The sector: 10 named original worlds plus the Core anomaly. The three SURVEY worlds are the
 *  drill targets; the rest are charted landmarks, gravity wells and scenery. Positions are
 *  hand-placed so the chart reads cleanly at thumbnail scale. */
const WORLDS = [
  world('kestrel', 110, 380, 22, 'KESTREL PRIME', 'HOME PORT', '#8fd0ff', '#2b5f8a', 0, false),
  world('solace', 180, 240, 20, 'SOLACE', 'JUNGLE WORLD', '#7ddb8a', '#2c6b3a', 0, false),
  world('velmira', 280, 130, 26, 'VELMIRA', 'ICE WORLD', '#7fd4ff', '#2b6ea6', 1, true, 'Ice caves under the shelf', 'GLACIER ORE'),
  world('lumen', 420, 90, 18, 'LUMEN', 'CRYSTAL WORLD', '#e8b7ff', '#6b3a8a', 0, false),
  world('halcyon', 420, 320, 24, 'HALCYON', 'OCEAN WORLD', '#4fc3f7', '#1d5f8a', 0, false),
  world('thessal', 560, 150, 26, 'THESSAL', 'RUST DESERT', '#ffb347', '#a65a1e', 1, true, 'Buried relay, still warm', 'RUST ORE'),
  world('nyx', 700, 380, 20, 'NYX', 'DARK WORLD', '#9a8fd0', '#3a2f5e', 0, false),
  world('orrok', 850, 140, 26, 'ORROK', 'VOLCANIC FIELD', '#ff6b4a', '#8f2f1d', 1, true, 'Magma vents, stable rim', 'EMBER ORE'),
  world('braxton', 950, 350, 34, 'BRAXTON', 'RINGED GIANT', '#e8c15a', '#8a6a2a', 1, false),
  world('core', 1020, 240, 24, 'THE CORE', 'ANOMALY', '#ffe9a8', '#8a6a2a', 0, false),
];

/** The Helix Relic: a glowing anomaly off the route; charting it opens the Ancient Phase Conduit. */
const RELIC = { data: 10, radius: 40, x: 700, y: 240 };

/** The conduit (Relic Shortcut): a cyan-gold dashed slipway from the outer survey worlds,
 *  through the Relic, to the Core. Drawn on flight and chart; solid gold once the relic is found. */
const CONDUIT_POINTS = [
  { x: 280, y: 130 },
  { x: 700, y: 240 },
  { x: 1020, y: 240 },
];

/** The three drill nodes on every survey world's surface diorama, in spline order. */
const DRILL_NODES = [
  { id: 'vein', name: 'SURFACE VEIN', kind: 'ORE', ore: 4 },
  { id: 'fracture', name: 'DEEP FRACTURE', kind: 'ORE', ore: 6 },
  { id: 'relic', name: 'BURIED RELIC', kind: 'RELIC', ore: 0 },
];

/** Surface diorama strata palettes, one per survey world (sky, 3 strata, ground line).
 *  Per-world surface treatment: `vein`/`facet` colour the bedrock veins and mid-layer facets,
 *  `geyserBase`/`geyserTop`/`geyserCore` colour the geyser plume, `giant`/`giantRing` colour the
 *  ringed planet in the upper sky, `ridge` colours the distant silhouette peaks, and
 *  `volcanic` switches the ridge style to jagged volcanic ridges + a parked lander. */
const STRATA = {
  velmira: { volcanic: false, ridge: '#0d1a2a', sky: ['#0a1a2e', '#12395c'], layers: ['#5a9ec4', '#3a6a94', '#1a2440'], accent: '#9fe8ff', spire: '#0d1a2a', giant: ['#cfeeff', '#7fb8dd', '#2c5a7a'], giantRing: 'rgba(232,240,255,0.75)', vein: 'rgba(95,232,208,0.55)', facet: 'rgba(168,224,248,0.75)', facetStroke: null, geyserBase: 'rgba(220,245,255,0.85)', geyserTop: 'rgba(220,245,255,0)', geyserCore: 'rgba(255,255,255,0.95)' },
  thessal: { volcanic: false, ridge: '#1c0f06', sky: ['#241407', '#4a2410'], layers: ['#b06a30', '#7a4a22', '#3d2410'], accent: '#ffb347', spire: '#1c0f06', giant: ['#cfeeff', '#7fb8dd', '#2c5a7a'], giantRing: 'rgba(232,240,255,0.75)', vein: 'rgba(255,179,71,0.55)', facet: 'rgba(255,179,71,0.7)', facetStroke: null, geyserBase: 'rgba(255,220,180,0.85)', geyserTop: 'rgba(255,220,180,0)', geyserCore: 'rgba(255,255,255,0.95)' },
  orrok: { volcanic: true, ridge: '#160a07', sky: ['#1c0a08', '#3d130c'], layers: ['#9a5a44', '#5c3626', '#2e1a12'], accent: '#ff6b4a', spire: '#160a07', giant: ['#ffe9a8', '#e8a54a', '#7a3a1a'], giantRing: 'rgba(255,220,150,0.8)', vein: 'rgba(255,140,66,0.9)', facet: 'rgba(24,12,8,0.9)', facetStroke: 'rgba(255,140,66,0.8)', geyserBase: 'rgba(255,110,60,0.9)', geyserTop: 'rgba(255,110,60,0)', geyserCore: 'rgba(255,240,200,0.95)' },
};

const SHIP = {
  thrust: 340, brake: 0.94, damp: 0.985, maxSpeed: 320,
  radius: 13, invulnerable: 1.5, fuelBurn: 2.2,
};

const ROVER = { drillSeconds: 1.4, speed: 220 };

/** Draw scales: the ship and rover are drawn larger than their physics bodies so they read
 *  as heroes in stills (the collision radii in SHIP/ROVER are unchanged). */
const SHIP_DRAW_SCALE = 2.0;
const ROVER_DRAW_SCALE = 1.7;

const FUEL = { drain: 0.55, cell: 30, thrustCost: 0.9, max: 100 };
const HULL = 3;

const ASTEROID = { speedJitter: 40, speed: 55, maxRadius: 24, minRadius: 10, intervalJitter: 0.6, interval: 1.1 };
const SHARD = { radius: 9, intervalJitter: 0.8, interval: 1.8 };
const FUELCELL = { radius: 11, intervalJitter: 3, interval: 7 };
const GRAVITY = 9000;

const PALETTE = {
  space: '#0a0f1e',
  backdrop: '#04060c',
  nebula1: '#16233f',
  nebula2: '#2a1535',
  route: '#3d6fb4',
  routeGlow: '#7fb2ff',
  conduit: '#5fe8d0',
  conduitGold: '#e8c15a',
  relic: '#ffe9a8',
  shard: '#9fe8ff',
  fuelcell: '#7dff9e',
  asteroid: '#8d97a8',
  asteroidDark: '#5b6472',
  ship: '#e8eef7',
  shipAccent: '#ff9d4d',
  flame: '#ffb347',
  rover: '#d8c27a',
  roverDark: '#8a7440',
  panel: 'rgba(8, 13, 26, 0.88)',
  panelEdge: '#2c3f63',
  text: '#eef1f5',
  muted: '#9aa5b8',
  gold: '#e8c15a',
  good: '#7dff9e',
  bad: '#ff6b5e',
  cyan: '#5fe8d0',
};

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** Where the best survey is kept between visits (this browser only). */
const BEST_KEY = 'helix-drift.best';

/** The default seed for deterministic sector generation: the same seed always builds the
 *  same sector, so a survey can be replayed exactly. */
const DEFAULT_SEED = 4207;
