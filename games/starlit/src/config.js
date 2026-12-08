// config.js — every tuning number for STARLIT SURVEY in one place: viewport, palette,
// expedition limits, ship physics, scan and drill rates, port prices. The simulation
// modules read these; nothing else hard-codes a balance value.

/** Canvas size. 1280x800 scales to the judge's 768x480 cover at exactly 0.6x. */
export const VIEW = { width: 1280, height: 800 };

/** Fiction-fit palette: deep navy space, amber fuel, cyan scan, gold relics. */
export const COLORS = {
  space: '#080c16',
  panel: 'rgba(12,18,32,0.88)',
  panelEdge: '#334155',
  text: '#e8eef7',
  muted: '#94a3b8',
  fuel: '#f59e0b',
  scan: '#22d3ee',
  charted: '#22d3ee',
  relic: '#facc15',
  danger: '#f87171',
  good: '#4ade80',
  regolith: '#b45309',
  regolithLight: '#d97706',
};

/** Expedition frame: chart 16 systems, recover 4 relics, chart the core in 20 days. */
export const EXPEDITION = {
  systemCount: 16,
  relicGoal: 4,
  dayLimit: 20,
  startCredits: 40,
  startFuel: 100,
};

/** Ship handling in system flight: thrust, drift, and the planet's gravity well. */
export const SHIP = {
  thrustAccel: 150, // px/s^2 at engine level 0
  engineBonus: 35, // extra accel per engine upgrade
  gravityMu: 1800000, // px^3/s^2 of the dominant planet — strong enough to bend a coast into a visible slingshot
  gravitySoftening: 2600, // keeps the well finite near the surface
  maxSpeed: 340,
  drag: 0.06, // gentle drift damping per second
  fuelPerThrustSecond: 1.6,
  scanRange: 360,
  landRange: 150, // distance from planet centre to offer landing
  landMaxSpeed: 70,
  scoopRate: 7, // fuel per second inside a gas giant's ring
  trailLength: 60,
};

/** Scan and surface rates. */
export const SURVEY = {
  scanSeconds: 4.5, // base time to survey a world at scanner level 0
  scannerBonus: 0.85, // scan time multiplier per scanner upgrade
  drillSeconds: 4.0,
  drillBattery: 30,
  batteryMax: 100,
  roverSpeed: 150, // px/s along the surface spline
  stormSeconds: 80, // dust front arrival after touchdown
  stormDamage: 22,
  dataValue: 12, // credits per survey-data unit at port
  oreValue: 8, // credits per ore unit at port
};

/** Port Meridian prices and upgrade costs. */
export const PORT = {
  fuelPrice: 1, // credits per 2 fuel
  repairPrice: 1, // credits per 2 hull
  upgrades: {
    engine: { cost: 60, label: 'ENGINE', blurb: '+thrust' },
    scanner: { cost: 50, label: 'SCANNER', blurb: 'faster surveys' },
    tank: { cost: 45, label: 'TANK', blurb: '+40 fuel cap' },
    hull: { cost: 55, label: 'HULL', blurb: '+40 hull cap' },
  },
};

/** Site yields when a surface drill node finishes. */
export const SITE_YIELDS = {
  fuel: { fuel: 26 },
  ore: { ore: 5 },
  data: { data: 3 },
  relic: { relic: 1 },
};
