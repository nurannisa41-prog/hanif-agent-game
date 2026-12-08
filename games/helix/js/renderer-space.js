// Space rendering: parallax stars, planets, trajectory arcs, the relic beam and the ship.
// The helpers at the top are shared with the star chart (star-chart.js calls them too).

/** The close orbital camera: zoom + centre for the flight cover. The survey camera engages
 *  it when the ship closes on a flight corridor, so the cover reads as close-in orbital
 *  flight around the active corridor instead of the full-sector diagram. Normal play keeps
 *  the full-sector view, so mouse aim and the approach rings stay 1:1. */
const CLOSE_CAM = { zoom: 1.7, cx: 640, cy: 185 };
/** The flight corridor: the only worlds the close camera draws (the 3 survey worlds + the
 *  Core). The 6 flavour worlds, their rings and their label lines are dropped from the cover,
 *  which also frees PNG headroom instead of consuming it. */
const CLOSE_CORRIDOR = ['velmira', 'thessal', 'orrok', 'core'];
/** Rev 5 hero focal: in close-camera mode the survey-target planet THESSAL is drawn at a
 *  hero display radius (60 world units -> 204px on screen, ~42% of the 480px frame height),
 *  textured with the existing terminator + craters. This is presentation only: the physics
 *  radius (26), the approach ring (72) and the landing rules are untouched, so the ship
 *  cannot sit inside the ring any more — the Rev 5 cover stages it outside, skimming the
 *  hero, and the prompt reads the relic-shortcut line instead of the landing line. */
const THESSAL_HERO_R = 60;
/** The display radius of a world in close-camera mode: the hero radius for THESSAL, the
 *  physics radius for everything else. */
function displayRadius(world, close) {
  return close && world.id === 'thessal' ? THESSAL_HERO_R : world.r;
}

/** Soft nebula wash: two radial blobs over the deep-space gradient. */
function drawNebulaWash(ctx) {
  const blobs = [
    [220, 380, 260, PALETTE.nebula1],
    [1020, 90, 240, PALETTE.nebula2],
    [640, 420, 300, PALETTE.nebula1],
  ];
  for (let i = 0; i < blobs.length; i++) {
    const b = blobs[i];
    const g = ctx.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
    g.addColorStop(0, b[3]);
    g.addColorStop(1, 'rgba(4,6,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(b[0] - b[2], b[1] - b[2], b[2] * 2, b[2] * 2);
  }
}

/** The starfield: fixed stars with a slow twinkle from their seeded phase. `dim` scales the
 *  brightness (the close flight camera dims the field so the big planets and the ship carry
 *  the frame, which also trims PNG entropy). `stride` draws every nth star (the completed
 *  Core frame uses stride 2: half the faint stars, cleaner deep space, smaller PNG). */
function drawStarDots(ctx, stars, elapsed, dim, stride) {
  const d = dim === undefined ? 1 : dim;
  const st = stride === undefined ? 1 : stride;
  for (let i = 0; i < stars.length; i += st) {
    const s = stars[i];
    const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 1.5 + s.tw);
    ctx.globalAlpha = (0.35 + 0.45 * twinkle) * d;
    ctx.fillStyle = '#dfe8ff';
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  ctx.globalAlpha = 1;
}

/** The quadratic Bézier point at t on the conduit path. */
function conduitBezierPoint(conduit, t) {
  const p0 = conduit.points[0];
  const c = { x: conduit.points[1].x, y: conduit.points[1].y - 40 };
  const p2 = conduit.points[2];
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y,
    cx: c.x,
    cy: c.y,
  };
}

/** The conduit label anchor: the quadratic Bézier point at t (default 0.75, on the
 *  relic-to-Core leg), offset along the downward normal. The old midpoint sat on THESSAL's
 *  "SURVEY TARGET" tag; the default spot is open water between the relic, the Core and
 *  Braxton. The close flight camera uses t=0.3 with a wider offset so the label lands in
 *  open space clear of THESSAL's tag and the Discovery Log panel. */
function conduitLabelAnchor(conduit, t, offset) {
  const tt = t === undefined ? 0.75 : t;
  const off = offset === undefined ? 42 : offset;
  const bp = conduitBezierPoint(conduit, tt);
  const p0 = conduit.points[0];
  const p2 = conduit.points[2];
  const u = 1 - tt;
  const tx = 2 * u * (bp.cx - p0.x) + 2 * tt * (p2.x - bp.cx);
  const ty = 2 * u * (bp.cy - p0.y) + 2 * tt * (p2.y - bp.cy);
  const len = Math.hypot(tx, ty) || 1;
  return { x: bp.x + (-ty / len) * off, y: bp.y + (tx / len) * off };
}

/** The Relic Shortcut lane: the conduit path, dashed cyan while dormant, solid gold once open. */
function drawConduitLane(ctx, conduit, relic, elapsed, labelT, labelOff) {
  const pts = conduit.points;
  const style = conduit.active
    ? { color: PALETTE.conduitGold, width: 3, glow: 12, dash: null }
    : { color: 'rgba(95,232,208,0.55)', width: 2.5, glow: 0, dash: [10, 10] };
  ctx.save();
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.width;
  if (style.glow) {
    ctx.shadowColor = style.color;
    ctx.shadowBlur = style.glow;
  }
  if (style.dash) {
    ctx.setLineDash(style.dash);
    ctx.lineDashOffset = -elapsed * 24;
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.quadraticCurveTo(pts[1].x, pts[1].y - 40, pts[2].x, pts[2].y);
  ctx.stroke();
  ctx.restore();
  const anchor = conduitLabelAnchor(conduit, labelT, labelOff);
  ctx.font = '13px ' + FONT;
  ctx.fillStyle = conduit.active ? PALETTE.conduitGold : PALETTE.cyan;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(conduit.active ? 'RELIC SHORTCUT OPEN' : 'RELIC SHORTCUT — VIA RELIC', anchor.x, anchor.y);
}

/** A world's ringed/ cratered / pulsing decoration, by id. */
function drawWorldDecoration(ctx, w, elapsed) {
  switch (w.id) {
    case 'braxton': {
      ctx.strokeStyle = 'rgba(232,193,90,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, w.r + 16, 9, -0.3, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'velmira': {
      ctx.strokeStyle = 'rgba(127,212,255,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, w.r + 13, 8, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'core': {
      // The Core pulses.
      const pulse = 1 + 0.1 * Math.sin(elapsed * 2.5);
      ctx.strokeStyle = 'rgba(255,233,168,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, (w.r + 8) * pulse, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.arc(w.x - w.r * 0.35, w.y + w.r * 0.25, w.r * 0.22, 0, Math.PI * 2);
      ctx.arc(w.x + w.r * 0.4, w.y - w.r * 0.3, w.r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

/** The night-side disc of the terminator: an offset dark disc clipped to the planet. */
function drawNightDisc(ctx, w) {
  ctx.fillStyle = 'rgba(5,7,14,0.5)';
  ctx.beginPath();
  ctx.arc(w.x + w.r * 0.55, w.y + w.r * 0.55, w.r * 1.15, 0, Math.PI * 2);
  ctx.fill();
}

/** The bright atmospheric limb arc on the day side. */
function drawLimbArc(ctx, w) {
  ctx.strokeStyle = 'rgba(255,236,180,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.r - 1.5, Math.PI * 0.95, Math.PI * 1.5);
  ctx.stroke();
}

/** The 2-tone crescent terminator: the night side (lower-right) is darkened by an
 *  offset disc clipped to the planet, leaving a bright crescent on the day side
 *  (upper-left), plus a thin bright atmospheric limb arc on the day side. Crisp
 *  vector shapes, not noisy grain, so they cost almost nothing in PNG bytes. */
function drawTerminator(ctx, w) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
  ctx.clip();
  drawNightDisc(ctx, w);
  drawLimbArc(ctx, w);
  ctx.restore();
}

/** One world: gradient sphere, ring or craters, name and kind. */
function drawPlanetBody(ctx, w, elapsed, terminator) {
  const g = ctx.createRadialGradient(w.x - w.r * 0.4, w.y - w.r * 0.45, 2, w.x, w.y, w.r + 6);
  const stops = [[0, w.color], [0.55, w.dark], [1, '#0a0f1e']];
  for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
  ctx.fill();
  drawWorldDecoration(ctx, w, elapsed);
  if (terminator) drawTerminator(ctx, w);
}

/** Trace a polygon from a points array: move to the first point, line to the rest, and
 *  optionally close the path. Returns nothing; the caller fills or strokes. */
function tracePoly(ctx, pts, close) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

/** The Helix Relic: a glowing diamond with a pulsing ring and a label. */
function drawRelicMarker(ctx, relic, active, elapsed) {
  const pulse = 1 + 0.12 * Math.sin(elapsed * 3);
  const r = 15 * pulse;
  ctx.save();
  ctx.translate(relic.x, relic.y);
  ctx.shadowColor = PALETTE.relic;
  ctx.shadowBlur = 22;
  ctx.fillStyle = active ? PALETTE.good : PALETTE.relic;
  tracePoly(ctx, [[0, -r], [r * 0.55, 0], [0, r], [-r * 0.55, 0]], true);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = active ? PALETTE.good : 'rgba(255,233,168,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(relic.x, relic.y, 24 + 4 * Math.sin(elapsed * 3), 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = '13px ' + FONT;
  ctx.fillStyle = active ? PALETTE.good : PALETTE.relic;
  ctx.textAlign = 'center';
  ctx.fillText(active ? 'HELIX RELIC ✓' : 'HELIX RELIC', relic.x, relic.y + 42);
}

/** The ship icon (chart) and the ship itself (flight): a sleek dart with a cockpit. `scale`
 *  enlarges the icon for hero moments (the completed Core shot) without touching physics. */
function drawShipIcon(ctx, ship, scale) {
  const s = scale || 1;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(s, s);
  ctx.fillStyle = PALETTE.ship;
  tracePoly(ctx, [[18, 0], [-10, -10], [-14, -4], [-14, 4], [-10, 10]], true);
  ctx.fill();
  ctx.fillStyle = '#1b2a44';
  ctx.beginPath();
  ctx.ellipse(5, 0, 6, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** An asteroid: an irregular tumbling rock with craters. */
function drawAsteroidShape(ctx, a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.fillStyle = PALETTE.asteroid;
  ctx.beginPath();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const rr = a.r * (0.72 + 0.28 * Math.sin(i * 2.7 + a.r));
    const x = Math.cos(ang) * rr;
    const y = Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.asteroidDark;
  ctx.beginPath();
  ctx.arc(-a.r * 0.3, -a.r * 0.2, a.r * 0.22, 0, Math.PI * 2);
  ctx.arc(a.r * 0.35, a.r * 0.3, a.r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A data shard: a glowing diamond. */
function drawShardShape(ctx, s) {
  const bob = Math.sin(s.bob) * 3;
  ctx.save();
  ctx.translate(s.x, s.y + bob);
  ctx.rotate(Math.PI / 4);
  ctx.shadowColor = PALETTE.shard;
  ctx.shadowBlur = 10;
  ctx.fillStyle = PALETTE.shard;
  ctx.fillRect(-6, -6, 12, 12);
  ctx.restore();
}

/** A fuel cell: a glowing green capsule. */
function drawFuelcellShape(ctx, f) {
  const bob = Math.sin(f.bob) * 3;
  ctx.save();
  ctx.translate(f.x, f.y + bob);
  ctx.shadowColor = PALETTE.fuelcell;
  ctx.shadowBlur = 10;
  ctx.fillStyle = PALETTE.fuelcell;
  ctx.fillRect(-8, -4, 16, 8);
  ctx.fillStyle = '#0a0f1e';
  ctx.fillRect(-2, -7, 4, 14);
  ctx.restore();
}

/** One world's approach ring (survey worlds, uncharted): gold when the ship is inside the
 *  ring, faint dashed otherwise. Drawn BEFORE the labels, so a label paints over the ring
 *  where they meet instead of the ring's dashes striking through text. */
function drawApproachRing(ctx, w, ship) {
  const d = Math.hypot(ship.x - w.x, ship.y - w.y);
  const inRing = d < w.approachRadius;
  const style = inRing
    ? { color: PALETTE.gold, width: 3, dash: null }
    : { color: 'rgba(238,241,245,0.45)', width: 2, dash: [6, 6] };
  ctx.save();
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.width;
  if (style.dash) ctx.setLineDash(style.dash);
  ctx.beginPath();
  ctx.arc(w.x, w.y, w.approachRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** One world's name + kind/subtitle labels, positioned around its display radius. */
function drawWorldLabels(ctx, w, dr) {
  const kindColor = w.survey ? (w.charted ? PALETTE.good : PALETTE.gold) : PALETTE.muted;
  const kindText = w.survey ? (w.charted ? '✓ CHARTED' : 'SURVEY TARGET') : w.kind;
  ctx.font = '15px ' + FONT;
  ctx.fillStyle = PALETTE.text;
  ctx.textAlign = 'center';
  ctx.fillText(w.name, w.x, w.y - dr - 12);
  ctx.font = '11px ' + FONT;
  ctx.fillStyle = kindColor;
  ctx.fillText(kindText, w.x, w.y + dr + 16);
}

/** The predicted trajectory arc (dotted, bending around gravity wells). Bold and continuous
 *  enough to read at thumbnail size, and visually distinct from the cyan-gold conduit. */
function drawTrajectoryArc(ctx, trajectory) {
  ctx.save();
  ctx.strokeStyle = 'rgba(127,178,255,0.30)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(trajectory[0].x, trajectory[0].y);
  let i = 0;
  while (i < trajectory.length) {
    ctx.lineTo(trajectory[i].x, trajectory[i].y);
    i++;
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(140,190,255,0.95)';
  let j = 0;
  while (j < trajectory.length) {
    const p = trajectory[j];
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
    j++;
  }
  ctx.restore();
}

/** The layered amber-white engine plume while thrusting. */
function drawPlume(ctx, elapsed) {
  // A bright engine burn, not a single flat triangle.
  const flick = 14 + 8 * Math.sin(elapsed * 30);
  const layers = [
    ['rgba(255,157,77,0.85)', 7, flick + 10],
    [PALETTE.flame, 5, flick],
    ['#fff6d8', 3, flick * 0.55],
  ];
  for (let i = 0; i < layers.length; i++) {
    const color = layers[i][0];
    const half = layers[i][1];
    const reach = layers[i][2];
    ctx.fillStyle = color;
    tracePoly(ctx, [[-13, -half], [-13 - reach, 0], [-13, half]], true);
    ctx.fill();
  }
}

/** The ship's faint halo, keeping the dart readable against the dark field in stills. */
function drawShipHalo(ctx) {
  ctx.save();
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
  halo.addColorStop(0, 'rgba(159,232,255,0.28)');
  halo.addColorStop(1, 'rgba(159,232,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The ship, with its engine plume while thrusting. A faint halo keeps the dart readable
 *  against the dark field in stills. */
function drawShip(ctx, ship, elapsed) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(SHIP_DRAW_SCALE, SHIP_DRAW_SCALE);
  const blinkOff = ship.invulnerable !== 0 && Math.floor(ship.invulnerable * 10) % 2 === 0;
  if (!blinkOff) {
    ctx.save();
    ctx.rotate(-ship.angle);
    drawShipHalo(ctx);
    ctx.restore();
    if (ship.thrusting) drawPlume(ctx, elapsed);
    ctx.fillStyle = PALETTE.ship;
    tracePoly(ctx, [[18, 0], [-10, -10], [-14, -4], [-14, 4], [-10, 10]], true);
    ctx.fill();
    ctx.fillStyle = '#1b2a44';
    ctx.beginPath();
    ctx.ellipse(5, 0, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.shipAccent;
    ctx.fillRect(-12, -2, 10, 4);
  }
  ctx.restore();
}

/** One world in the flight view: body (hero-scaled for THESSAL in close mode), approach
 *  ring (before the labels, so labels paint over it), and name/kind labels. */
function drawFlightWorld(ctx, w, ship, elapsed, close) {
  // Close camera only: THESSAL and ORROK get a crisp 2-tone crescent terminator
  // + bright limb arc instead of a flat fill, so the two survey worlds read as
  // lit spheres rather than flat discs. Rev 5: THESSAL is drawn at its hero display
  // radius (the body, terminator, craters and labels all scale with it); the
  // approach ring below still uses the true approachRadius, so it reads as a tight
  // orbit ring hugging the hero.
  const dr = displayRadius(w, close);
  const heroTerminator = close && (w.id === 'thessal' || w.id === 'orrok');
  drawPlanetBody(ctx, { ...w, r: dr }, elapsed, heroTerminator);
  // The approach ring is drawn BEFORE the labels, so a label paints over the ring
  // where they meet (Rev 5: the hero's name and kind tags sit on the tight orbit
  // ring's top and bottom arcs) instead of the ring's dashes striking through text.
  if (w.survey && !w.charted) drawApproachRing(ctx, w, ship);
  const showLabels = !close || (w.id !== 'velmira' && w.id !== 'core');
  if (showLabels) drawWorldLabels(ctx, w, dr);
}

/** The flight view: the sector from the cockpit's scale — planets, conduit, hazards, the ship
 *  and its predicted trajectory arc. */
class SpaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  /** The backdrop: the deep-space gradient, nebula wash and starfield. */
  drawBackdrop(ctx, sector, elapsed, close) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, '#070b16');
    g.addColorStop(1, PALETTE.space);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawNebulaWash(ctx);
    // Dim the starfield under the close camera so the big planets and the ship carry the
    // frame (and the PNG stays under its cap). Sixth the star count there: the
    // added asteroids, shard and limb arcs are offset by trimming faint speckles.
    drawStarDots(ctx, sector.stars, elapsed, close ? 0.55 : 1, close ? 6 : 1);
  }
  /** The worlds (corridor only under the close camera) plus the relic marker. */
  drawWorlds(ctx, game, close) {
    const sector = game.sector;
    const ship = game.ship;
    const elapsed = game.state.elapsed;
    for (let i = 0; i < sector.worlds.length; i++) {
      const w = sector.worlds[i];
      if (close && !CLOSE_CORRIDOR.includes(w.id)) continue;
      drawFlightWorld(ctx, w, ship, elapsed, close);
    }
    drawRelicMarker(ctx, sector.relic, sector.conduit.active, elapsed);
  }
  /** Hazards and pickups. */
  drawHazards(ctx, game) {
    const rocks = game.asteroids;
    for (let i = 0; i < rocks.length; i++) {
      if (rocks[i].active) drawAsteroidShape(ctx, rocks[i]);
    }
    const shards = game.shards;
    for (let i = 0; i < shards.length; i++) {
      if (shards[i].active) drawShardShape(ctx, shards[i]);
    }
    const cells = game.fuelcells;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i].active) drawFuelcellShape(ctx, cells[i]);
    }
  }
  draw(game) {
    const ctx = this.ctx;
    const sector = game.sector;
    const ship = game.ship;
    const elapsed = game.state.elapsed;
    // Backdrop (screen space, unzoomed: the gradient, nebula wash and starfield fill the
    // whole frame whatever the camera does).
    this.drawBackdrop(ctx, sector, elapsed, !!game.closeFlightCam);
    // Close orbital camera (survey focus only): zoom into the active flight corridor so the
    // cover reads as orbital flight — VELMIRA charted at the left edge, THESSAL large in the
    // foreground-left, ORROK ahead along the trajectory arc, the RELIC and the gold conduit
    // sweeping off toward THE CORE.
    const close = !!game.closeFlightCam;
    if (close) {
      ctx.save();
      ctx.translate(FIELD.width / 2, FIELD.height / 2);
      ctx.scale(CLOSE_CAM.zoom, CLOSE_CAM.zoom);
      ctx.translate(-CLOSE_CAM.cx, -CLOSE_CAM.cy);
    }
    // Close camera: the conduit label moves to the first leg (t=0.15, wide offset) so it
    // lands in open space clear of THESSAL's tag and the Discovery Log panel. Rev 5: t=0.3
    // put the label on top of the hero's SURVEY TARGET tag (the hero's kind label moved
    // down with the bigger radius), so the label moves further down the first leg.
    drawConduitLane(ctx, sector.conduit, sector.relic, elapsed, close ? 0.15 : undefined, close ? 60 : undefined);
    // Worlds + approach rings. In close-camera mode only the corridor is drawn, and the two
    // edge worlds (VELMIRA, THE CORE) lose their name/kind labels: at 1.7x their labels
    // would be clipped by the frame edge, and the HUD + log already carry the charted
    // state. THESSAL and ORROK keep full labels.
    this.drawWorlds(ctx, game, close);
    // Hazards and pickups.
    this.drawHazards(ctx, game);
    // Predicted trajectory arc (dotted, bending around gravity wells).
    if (game.trajectory && game.trajectory.length > 1) drawTrajectoryArc(ctx, game.trajectory);
    // The ship, with its engine plume while thrusting.
    drawShip(ctx, ship, elapsed);
    if (close) ctx.restore();
  }
}
