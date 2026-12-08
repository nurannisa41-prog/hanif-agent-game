// The star chart: the full sector view. Computes the fuel-range circle, plots the Relic
// Shortcut bypass lane, and draws the tactical chart (grid, worlds, rings, ship, readout).
// Drawing lives here because the chart is a view of its own, not the flight scene.

/**
 * The fuel-range circle: how far the ship can fly on its remaining fuel, at cruise thrust.
 * Radius scales with fuel; drawn as a dashed circle around the ship icon.
 */
function computeFuelRing(ledger, ship) {
  const cruiseSeconds = ledger.fuel / FUEL.drain;
  let range = cruiseSeconds * 14;
  if (range > 520) range = 520;
  let r = range;
  if (r < 30) r = 30;
  return { x: ship.x, y: ship.y, r };
}

/**
 * The shortcut bypass lane: the conduit path from the outer survey worlds through the Relic to
 * the Core, as a polyline for drawing. Thick and gold once the relic is found, dashed cyan
 * while the conduit is still dormant.
 */
function plotShortcutRoute(conduit) {
  const pts = conduit.points;
  const out = [];
  for (let i = 0; i < pts.length; i++) out.push({ x: pts[i].x, y: pts[i].y });
  return out;
}

/**
 * The completed frame's focus framing: a modest 1.18x zoom about the survey-worlds /
 * Core centroid, so 04 reads as a distinct Core-centred climax instead of a copy of
 * the full-sector chart (02). Peripheral unvisited flavour worlds are pushed toward/off the
 * edges. The docked completion plate (screen space) and the background stay fixed; only
 * the constellation zooms. COMPLETE_PLATE is the docked readout's screen rect: a world
 * whose zoomed centre lands under it is skipped (it would be hidden behind the panel).
 */
const COMPLETE_ZOOM = 1.18;
const COMPLETE_FOCUS = { x: 740, y: 225 };
const COMPLETE_PLATE = { x: 190, y: 376, w: 420, h: 52 };

/** A world's zoomed screen position under the completed-frame focus framing. */
function zoomedPos(w) {
  const zx = FIELD.width / 2 + COMPLETE_ZOOM * (w.x - COMPLETE_FOCUS.x);
  const zy = FIELD.height / 2 + COMPLETE_ZOOM * (w.y - COMPLETE_FOCUS.y);
  return { x: zx, y: zy };
}

/** True when a zoomed position lands under the docked completion plate (hidden behind it). */
function underPlate(pos) {
  const insideX = pos.x > COMPLETE_PLATE.x && pos.x < COMPLETE_PLATE.x + COMPLETE_PLATE.w;
  const insideY = pos.y > COMPLETE_PLATE.y && pos.y < COMPLETE_PLATE.y + COMPLETE_PLATE.h;
  return insideX && insideY;
}

/** Quadratic bezier point at parameter t. */
function bezPoint(p0, c, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y,
  };
}

/** Quadratic bezier tangent at parameter t. */
function bezTangent(p0, c, p2, t) {
  const u = 1 - t;
  return {
    x: 2 * u * (c.x - p0.x) + 2 * t * (p2.x - c.x),
    y: 2 * u * (c.y - p0.y) + 2 * t * (p2.y - c.y),
  };
}

/** The chart view: grid, worlds with charted/uncharted rings, fuel ring, shortcut lane, ship. */
class StarChartView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.target = null;
  }
  setTarget(world) {
    this.target = world;
  }
  /** The background: a tactical grid, or clean deep space once the survey is complete. */
  drawBackground(ctx, complete) {
    if (complete) {
      const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
      g.addColorStop(0, '#070b16');
      g.addColorStop(1, '#0a0f1e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      return;
    }
    ctx.fillStyle = '#070b16';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.strokeStyle = 'rgba(60, 90, 140, 0.18)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= FIELD.width; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, FIELD.height);
      ctx.stroke();
    }
    for (let y = 0; y <= FIELD.height; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(FIELD.width, y);
      ctx.stroke();
    }
  }
  /** One world's charted/uncharted ring. */
  drawWorldRing(ctx, w) {
    ctx.save();
    let style = 'rgba(238,241,245,0.25)';
    let width = 1;
    let dashed = false;
    if (w.survey && w.charted) {
      style = PALETTE.good;
      width = 3;
    } else if (w.survey) {
      style = 'rgba(238,241,245,0.5)';
      width = 2;
      dashed = true;
    }
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    if (dashed) ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.r + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  /** One world's name + kind/subtitle. Skipped for flavour worlds and the Core on the
   *  completed frame (only charted survey worlds carry labels there). */
  drawWorldLabel(ctx, w, complete) {
    if (complete && (w.id === 'core' || !w.survey)) return;
    ctx.font = '15px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(w.name, w.x, w.y - w.r - 14);
    const sub = w.survey ? (w.charted ? '✓ CHARTED' : 'SURVEY TARGET') : w.kind;
    const subColor = w.survey ? (w.charted ? PALETTE.good : PALETTE.gold) : PALETTE.muted;
    ctx.font = '11px ' + FONT;
    ctx.fillStyle = subColor;
    ctx.fillText(sub, w.x, w.y + w.r + 18);
  }
  /** The completed survey's golden harmonic scan rings + converging conduit chevrons. */
  drawCompleteFlair(ctx, sector, elapsed) {
    const core = findWorld(sector, 'core');
    if (!core) return;
    for (let i = 0; i < 3; i++) {
      const rr = core.r + 16 + i * 18 + 5 * Math.sin(elapsed * 2 + i * 1.2);
      ctx.save();
      ctx.strokeStyle = 'rgba(232,193,90,' + (0.8 - i * 0.22) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(core.x, core.y, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Chevrons on the conduit's relic-to-Core leg, pointing at the Core.
    const p0 = sector.conduit.points[0];
    const c = { x: sector.conduit.points[1].x, y: sector.conduit.points[1].y - 40 };
    const p2 = sector.conduit.points[2];
    ctx.save();
    ctx.strokeStyle = PALETTE.conduitGold;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const ts = [0.62, 0.74, 0.86];
    for (let ti = 0; ti < ts.length; ti++) {
      const t = ts[ti];
      const b = bezPoint(p0, c, p2, t);
      const tan = bezTangent(p0, c, p2, t);
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(tan.y, tan.x));
      ctx.beginPath();
      ctx.moveTo(-7, -7);
      ctx.lineTo(3, 0);
      ctx.lineTo(-7, 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    // "THE CORE" sits just outside the outermost harmonic scan ring (max radius
    // core.r + 16 + 2*18 + 5), with no backing plate and no ANOMALY sub-label —
    // the docked completion plate already identifies THE CORE as charted — so all
    // 3 concentric rings stay unbroken and the plate removal frees PNG bytes.
    ctx.font = '15px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(core.name, core.x, core.y - core.r - 69);
  }
  /** Expedition completion readout: survey totals read live from the ledger. */
  drawCompleteReadout(ctx, ledger, x, y) {
    const pw = 420;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, pw, 52);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, pw - 2, 50);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.gold;
    ctx.textAlign = 'left';
    ctx.fillText('THE CORE — CHARTED', x + 12, y + 20);
    ctx.font = '11px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('3/3 SURVEYS · RELIC CONDUIT LOCKED · ' + ledger.ore + ' ORE / ' + ledger.data + ' DATA', x + 12, y + 40);
  }
  /** The docked target readout (a small panel, never a modal). Docked bottom-left,
   *  below the planet cluster: the old top-left box occluded VELMIRA. */
  drawReadout(ctx, ledger, complete) {
    if (!this.target) return;
    const w = this.target;
    const x = 190;
    const y = 376;
    if (complete) {
      // Expedition completion readout: the anti-climactic "No landing here" copy is
      // replaced by the survey totals, read live from the ledger (never hardcoded).
      this.drawCompleteReadout(ctx, ledger, x, y);
      return;
    }
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, 300, 52);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, 298, 50);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(w.name, x + 12, y + 19);
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    const status = w.survey ? (w.charted ? '  ·  ✓ CHARTED' : '  ·  UNCHARTED') : '';
    ctx.fillText(w.kind + status, x + 12, y + 34);
    const canLand = w.survey && !w.charted;
    ctx.fillStyle = canLand ? PALETTE.gold : PALETTE.muted;
    ctx.fillText(canLand ? 'Fly into the ring, press [3] to land' : 'No landing here', x + 12, y + 48);
  }
  draw(ctx, sector, ship, ledger, progress, elapsed) {
    // The completed survey renders over clean deep space (no tactical grid): the Core
    // culmination reads as an open-space constellation climax, not a copy of the chart.
    const complete = progress.complete;
    this.drawBackground(ctx, complete);
    // Nebula wash + stars. The completed survey renders over clean deep space with half the
    // faint stars (cleaner contrast, smaller PNG).
    if (complete) {
      // Focused Core framing: a modest 1.18x zoom about the survey-worlds / Core
      // centroid, so 04 reads as a distinct Core-centred climax instead of a copy of
      // the full-sector chart. The background above and the docked readout below stay
      // in screen space; only the constellation zooms.
      ctx.save();
      ctx.translate(FIELD.width / 2, FIELD.height / 2);
      ctx.scale(COMPLETE_ZOOM, COMPLETE_ZOOM);
      ctx.translate(-COMPLETE_FOCUS.x, -COMPLETE_FOCUS.y);
    }
    drawNebulaWash(ctx);
    drawStarDots(ctx, sector.stars, elapsed, 1, complete ? 2 : 1);
    // The Relic Shortcut bypass lane (under the worlds).
    drawConduitLane(ctx, sector.conduit, sector.relic, elapsed);
    // Worlds.
    const worlds = sector.worlds;
    for (let wi = 0; wi < worlds.length; wi++) {
      const w = worlds[wi];
      // A world whose zoomed centre lands under the docked completion plate is
      // skipped (it would be hidden behind the panel); the zoom pushes the peripheral
      // flavour worlds toward the edges, and NYX lands on the plate.
      if (complete && underPlate(zoomedPos(w))) continue;
      drawPlanetBody(ctx, w, elapsed);
      this.drawWorldRing(ctx, w);
      this.drawWorldLabel(ctx, w, complete);
    }
    // The relic.
    drawRelicMarker(ctx, sector.relic, sector.conduit.active, elapsed);
    // Fuel-range circle around the ship.
    const ring = computeFuelRing(ledger, ship);
    ctx.save();
    ctx.strokeStyle = 'rgba(125,255,158,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.font = '12px ' + FONT;
    ctx.fillStyle = PALETTE.good;
    ctx.textAlign = 'left';
    ctx.fillText('FUEL RANGE', ring.x + 8, ring.y - ring.r + 14);
    // Ship icon (enlarged once the survey is complete, so 04 reads as a culmination).
    drawShipIcon(ctx, ship, progress.complete ? 1.5 : 1);
    // Completed survey: golden harmonic scan rings pulsing from the Core, and bright
    // converging conduit chevrons along the relic-to-Core leg. Crisp vector geometry only
    // (no blur or grain) so the frame stays under the 256 KiB cap.
    if (progress.complete) this.drawCompleteFlair(ctx, sector, elapsed);
    if (complete) ctx.restore();
    this.drawReadout(ctx, ledger, complete);
  }
}
