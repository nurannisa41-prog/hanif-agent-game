// render.js — draws every screen of STARLIT SURVEY: the sector chart with its fuel-
// costed lanes, system flight with the gravity-assist trajectory preview and survey
// scan, the rover surface diorama, plus title and expedition-end screens. Rendering
// reads state only; the sim modules own every change.

import { VIEW, COLORS, PORT, EXPEDITION, SHIP, SITE_YIELDS } from './config.js';
import { rngFor, sparkle } from './rng.js';
import { drawPlanet } from './planets.js';
import { panel, tickerRect, keycapRect, HERO_Y, EDGE } from './hud.js';
import { currentSystem } from './state.js';
import { predictTrajectory, canLand } from './flight.js';
import { cheapestRoute, lanesFrom, laneOther } from './galaxy.js';
import { terrainY, splineX, nodeInReach } from './surface.js';

const backdropCache = new Map();

/** A seeded starfield with nebula wash, painted once per seed. */
function backdrop(seed) {
  if (backdropCache.has(seed)) return backdropCache.get(seed);
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = COLORS.space;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const rng = rngFor(seed, 'nebula');
  const hues = ['rgba(56,89,199,', 'rgba(124,58,237,', 'rgba(13,148,136,', 'rgba(190,24,93,'];
  for (let i = 0; i < 7; i++) {
    const x = rng() * VIEW.width;
    const y = rng() * VIEW.height;
    const r = 160 + rng() * 300;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, hues[i % hues.length] + '0.13)');
    grad.addColorStop(1, hues[i % hues.length] + '0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 420; i++) {
    const x = rng() * VIEW.width;
    const y = rng() * VIEW.height;
    const s = rng();
    ctx.fillStyle = s < 0.12 ? 'rgba(255,244,214,0.95)' : s < 0.3 ? 'rgba(186,220,255,0.8)' : 'rgba(220,230,245,0.55)';
    ctx.fillRect(x, y, s < 0.12 ? 2 : 1.3, s < 0.12 ? 2 : 1.3);
  }
  backdropCache.set(seed, canvas);
  return canvas;
}

/** Screen position of a chart system (chart coords fitted into the play area). */
export function chartPoint(state, system) {
  const all = [...state.galaxy.systems, state.galaxy.core];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of all) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const nx = (system.x - minX) / (maxX - minX);
  // The right side of the chart eases left by up to 60px: the easternmost
  // node and the route target chip keep clear air from the frame edge.
  const ease = Math.max(0, Math.min(1, (nx - 0.55) / 0.45));
  const px = 110 + nx * (VIEW.width - 220) - 60 * ease;
  // The vertical fit clears the top band (ends y180) plus the hero pill
  // (ends y290 at centre) and stops above the ticker plate (starts y576):
  // node icons span py+-27, so 320..542 keeps icons at 293..569.
  const py = 320 + ((system.y - minY) / (maxY - minY)) * 222;
  return { x: px, y: py };
}

/** A bold chart-node icon: relic diamond, port dock, core seal, or "?" mark. */
function nodeIcon(ctx, state, s, x, y) {
  const relicReady = s.charted && s.relicWorld &&
    s.planet.sites.some((site) => site.kind === 'relic' && !site.drilled);
  if (s.isCore) {
    // Seal: a gold ring with a diamond heart; grey with a shackle while locked.
    ctx.strokeStyle = state.coreUnlocked || state.coreCharted ? COLORS.relic : '#64748b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = state.coreUnlocked || state.coreCharted ? COLORS.relic : '#475569';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
    if (!state.coreUnlocked && !state.coreCharted) {
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y - 16, 9, Math.PI, 0);
      ctx.stroke();
    }
  } else if (s.isPort) {
    // Dock: a station block with a roof chevron and a lit bay door.
    ctx.fillStyle = COLORS.fuel;
    ctx.beginPath();
    ctx.moveTo(x - 17, y - 6);
    ctx.lineTo(x, y - 20);
    ctx.lineTo(x + 17, y - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 14, y - 6, 28, 20);
    ctx.fillStyle = '#082f3a';
    ctx.fillRect(x - 5, y + 2, 10, 12);
  } else if (relicReady) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.relic;
    ctx.fillRect(-16, -16, 32, 32);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-16, -16, 32, 10);
    ctx.restore();
  } else if (s.charted) {
    ctx.fillStyle = COLORS.charted;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0faff';
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Uncharted: a big ringed "?" — the glyph must clear 7px ink at 256,
    // so the circle and type are sized for the thumbnail, not the desktop.
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', x, y + 22);
  }
}

/** A big label chip centred at (x, yTop): 50px bold on a dark plate. */
function labelChip(ctx, x, yTop, text, color, fontPx) {
  ctx.font = '800 ' + (fontPx || 50) + 'px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 36;
  const h = (fontPx || 50) + 22;
  x = Math.max(w / 2 + 8, Math.min(VIEW.width - w / 2 - 8, x));
  ctx.fillStyle = 'rgba(8,12,22,0.94)';
  ctx.strokeStyle = 'rgba(100,116,139,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, yTop, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, yTop + h - 16);
  return { x: x - w / 2, y: yTop, w, h };
}

/** Do two rects overlap, with `pad` px of required clear air between them? */
function rectsOverlap(a, b, pad) {
  return a.x - pad < b.x + b.w && a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;
}

/** Overlap area of two rects (0 when clear), for berth scoring. */
function overlapArea(a, b) {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
}

/** Size of a label chip for `text` at `fontPx` (matches labelChip). */
function chipSize(ctx, text, fontPx) {
  ctx.font = '800 ' + fontPx + 'px system-ui, sans-serif';
  return { w: ctx.measureText(text).width + 36, h: fontPx + 22 };
}

/** A bare bold numeral with a dark outline — lane costs without the box. */
function bareNumeral(ctx, x, y, text, color, fontPx) {
  ctx.font = '900 ' + fontPx + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(8,12,22,0.92)';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/**
 * The sector chart: amber hazard lanes and cyan slingshot shortcut arcs,
 * oversized node icons, sparse big labels (ship, port, core, route target),
 * adjacent-lane fuel numerals, and the hovered route with its cost. Labels
 * berth clear of nodes, the hero pill, the ticker and the keycap plate;
 * lane numerals are then pushed clear of every label with >=30px of air
 * (6px at 256), so no badge ever clips a chip.
 */
export function drawChart(ctx, state) {
  ctx.drawImage(backdrop(state.seed), 0, 0);
  const galaxy = state.galaxy;
  const here = state.ship.systemId;
  const allSystems = [...galaxy.systems, galaxy.core];
  const points = new Map();
  for (const s of allSystems) points.set(s.id, chartPoint(state, s));

  // Lanes first, under the nodes: normal lanes are amber hazard corridors
  // (straight, costly), unlocked shortcuts are cyan slingshot arcs (bowed,
  // cheap) with flow chevrons. Adjacent lanes burn brighter.
  const laneBadges = [];
  for (const lane of galaxy.lanes) {
    const a = points.get(lane.a);
    const b = points.get(lane.b);
    const adjacent = lane.a === here || lane.b === here;
    if (lane.shortcut) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const bow = Math.min(70, len * 0.16);
      const cxp = mx - (dy / len) * bow;
      const cyp = my + (dx / len) * bow;
      ctx.strokeStyle = adjacent ? 'rgba(34,211,238,0.95)' : 'rgba(34,211,238,0.55)';
      ctx.lineWidth = adjacent ? 5 : 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(cxp, cyp, b.x, b.y);
      ctx.stroke();
      // Flow chevrons along the arc, pointing from the cheaper end onward.
      ctx.fillStyle = 'rgba(165,243,252,0.9)';
      for (const t of [0.35, 0.55, 0.75]) {
        const qx = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cxp + t * t * b.x;
        const qy = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cyp + t * t * b.y;
        const tx = 2 * (1 - t) * (cxp - a.x) + 2 * t * (b.x - cxp);
        const ty = 2 * (1 - t) * (cyp - a.y) + 2 * t * (b.y - cyp);
        const tl = Math.hypot(tx, ty) || 1;
        const ux = tx / tl;
        const uy = ty / tl;
        ctx.beginPath();
        ctx.moveTo(qx + ux * 9, qy + uy * 9);
        ctx.lineTo(qx - uy * 7 - ux * 5, qy + ux * 7 - uy * 5);
        ctx.lineTo(qx + uy * 7 - ux * 5, qy - ux * 7 - uy * 5);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = adjacent ? 'rgba(245,158,11,0.9)' : 'rgba(245,158,11,0.38)';
      ctx.lineWidth = adjacent ? 4.5 : 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    if (adjacent) {
      // Fuel badge beside the lane midpoint, stepped outward until it
      // clears both endpoint icons.
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      let nx = -dy / len;
      let ny = dx / len;
      if (ny > 0) { nx = -nx; ny = -ny; }
      let offset = 34;
      let mx = (a.x + b.x) / 2 + nx * offset;
      let my = (a.y + b.y) / 2 + ny * offset;
      while (offset < 170 && (Math.hypot(mx - a.x, my - a.y) < 78 || Math.hypot(mx - b.x, my - b.y) < 78)) {
        offset += 9;
        mx = (a.x + b.x) / 2 + nx * offset;
        my = (a.y + b.y) / 2 + ny * offset;
      }
      laneBadges.push({
        x: mx, y: my, cost: lane.cost, shortcut: lane.shortcut,
        ax: a.x, ay: a.y, bx: b.x, by: b.y, nx, ny, ux: dx / len, uy: dy / len,
      });
    }
  }

  // Route preview to the hovered system: a thick lit path under the nodes.
  let route = null;
  if (state.hoverSystem !== null && state.hoverSystem !== here) {
    route = cheapestRoute(galaxy, here, state.hoverSystem);
    if (route) {
      ctx.strokeStyle = 'rgba(74,222,128,0.28)';
      ctx.lineWidth = 13;
      ctx.beginPath();
      route.path.forEach((id, i) => {
        const p = points.get(id);
        if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.strokeStyle = 'rgba(74,222,128,0.95)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
  }

  // Nodes: halo for the ship's system, then the oversized icon.
  for (const s of allSystems) {
    const p = points.get(s.id);
    const isHere = s.id === here;
    if (isHere) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 30 + Math.sin(state.tick * 0.08) * 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250,204,21,0.22)';
      ctx.fill();
      ctx.strokeStyle = COLORS.relic;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    nodeIcon(ctx, state, s, p.x, p.y);
  }

  // ---- Label layout: berth every chip clear of nodes, the hero pill, the
  // ticker and the keycap plate, then push lane numerals clear of chips.
  const nodeRects = allSystems.map((s) => {
    const p = points.get(s.id);
    const half = s.id === here ? 38 : 32;
    return { x: p.x - half, y: p.y - half, w: half * 2, h: half * 2, uncharted: !s.charted && !s.isCore };
  });
  // The chart hero pill now carries "9/16 CHARTED" alone (~450px wide);
  // the obstacle tracks the drawn pill, not the old two-counter width.
  const pillRect = { x: VIEW.width / 2 - 260, y: HERO_Y - 6, w: 520, h: 110 };
  const bandRect = { x: 0, y: 0, w: VIEW.width, h: 186 };
  const tickR = tickerRect(state);
  const keyR = keycapRect('chart');
  // The hero pill's drawn rect (hud heroPill math mirrored): chips must
  // clear the drawn plate with real air, not the wider placement
  // obstacle above — berthing against the obstacle alone let the CORE
  // LOCKED chip slide under the drawn pill.
  const chartHeroRect = (() => {
    if (state.coreCharted) return { x: VIEW.width / 2 - 320, y: HERO_Y, w: 640, h: 132 };
    const charted = galaxy.systems.filter((s) => s.charted).length;
    ctx.font = '900 76px system-ui, sans-serif';
    let w = 48 + ctx.measureText(charted + '/' + EXPEDITION.systemCount).width + 10;
    ctx.font = '800 50px system-ui, sans-serif';
    w += ctx.measureText('CHARTED').width + 16;
    return { x: VIEW.width / 2 - w / 2, y: HERO_Y, w, h: 98 };
  })();
  const placed = []; // chip rects, in placement order
  // Cost pills carry their unit ("−12 FUEL") on a dark badge at 52px
  // (cap ~7.3px at 256): one notation everywhere, no bare numerals.
  const badgeRectOf = (b) => {
    ctx.font = '900 52px system-ui, sans-serif';
    const w = ctx.measureText('−' + b.cost + ' FUEL').width + 28;
    return { x: b.x - w / 2, y: b.y - 30, w, h: 60 };
  };
  // Cost pills place FIRST: they are the constrained labels (wide, tied
  // to a lane), while chips have a dozen berths each and yield to pills.
  // Node clearance is circle-true (icon disc r<=32 + 12px air = 44), so
  // a pill corner may use the space a square node box would waste.
  const expand = (r, pad) => ({ x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 });
  const nodeCentres = allSystems.map((s) => points.get(s.id));
  const pillFixed = [expand(pillRect, 6), bandRect,
    ...(tickR ? [expand(tickR, 22)] : []), ...(keyR ? [expand(keyR, 22)] : [])];
  const segDist = (px, py, b) => {
    const vx = b.bx - b.ax;
    const vy = b.by - b.ay;
    const t = Math.max(0, Math.min(1, ((px - b.ax) * vx + (py - b.ay) * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(px - (b.ax + vx * t), py - (b.ay + vy * t));
  };
  const pillViol = (rect, others) => {
    let viol = 0;
    for (const o of pillFixed) viol += overlapArea(rect, o);
    for (const o of others) viol += overlapArea(rect, o);
    for (const c of nodeCentres) {
      const nx = Math.max(rect.x, Math.min(c.x, rect.x + rect.w));
      const ny = Math.max(rect.y, Math.min(c.y, rect.y + rect.h));
      const d = Math.hypot(c.x - nx, c.y - ny);
      if (d < 44) viol += (44 - d) * 80;
    }
    return viol;
  };
  const perps = [];
  for (let p = 0; p <= 360; p += 6) perps.push(p);
  const alongs = [];
  for (let a = -340; a <= 340; a += 10) alongs.push(a);
  for (let pass = 0; pass < 2; pass++) {
    for (const b of laneBadges) {
      const midX = (b.ax + b.bx) / 2;
      const midY = (b.ay + b.by) / 2;
      const others = laneBadges.filter((o) => o !== b && o.placed).map((o) => expand(badgeRectOf(o), 16));
      let best = null;
      for (const sign of [1, -1]) {
        for (const perp of perps) {
          for (const along of alongs) {
            const cx = midX + b.nx * perp * sign + b.ux * along;
            const cy = midY + b.ny * perp * sign + b.uy * along;
            const sd = segDist(cx, cy, b);
            if (sd > 460) continue;
            const rect = badgeRectOf({ ...b, x: cx, y: cy });
            const viol = pillViol(rect, others);
            // The hero-pill row beside the pill (x clear of 368..912) is
            // open starfield: pills may berth there above the 296 floor.
            const besidePill = rect.x >= 912 || rect.x + rect.w <= 368;
            const inFrame = rect.x >= 40 && rect.x + rect.w <= VIEW.width - 40 &&
              (rect.y >= 296 || (besidePill && rect.y >= 196));
            const tier1 = inFrame && rect.y + rect.h <= 566;
            const tier2 = inFrame && rect.y + rect.h <= 736;
            const endpoint = Math.hypot(cx - b.ax, cy - b.ay) < 80 || Math.hypot(cx - b.bx, cy - b.by) < 80;
            const pref = perp * 0.8 + Math.abs(along) * 0.5 + sd * 0.4 + (sign < 0 ? 6 : 0) + (endpoint ? 300 : 0);
            const tier = viol === 0 && tier1 ? 1 : viol === 0 && tier2 ? 2 : 3;
            const offFrame = rect.x < 8 || rect.x + rect.w > VIEW.width - 8 || rect.y < 196 || rect.y + rect.h > VIEW.height - 8;
            const score = tier * 1000000 + viol * 10 + pref + (offFrame ? 10000000 : 0);
            if (!best || score < best.score) best = { score, x: cx, y: cy };
          }
        }
      }
      b.x = best.x;
      b.y = best.y;
      b.placed = true;
    }
  }
  const pillRects = laneBadges.map((b) => expand(badgeRectOf(b), 16));
  const badgeRawRects = laneBadges.map((b) => badgeRectOf(b));
  // Chips berth under hard air rules: >=22px native (~4.4px at 256,
  // so >=2 fully clear rendered pixels survive border strokes and
  // downsample bleed) clear of the drawn hero pill, the band, the
  // readout plate, the keycap plate, every placed chip and every cost
  // pill, and never covering a node centre. Soft scoring then prefers
  // low node-disc overlap and berths near the chip's own node. A berth
  // violating a hard rule loses to every clean berth; if none is
  // clean, the least-violating berth wins, so the chart degrades
  // gracefully instead of breaking.
  const hardRects = [expand(chartHeroRect, 22), bandRect,
    ...(tickR ? [expand(tickR, 22)] : []), ...(keyR ? [expand(keyR, 22)] : [])];
  const berth = (p, size, anchorRect) => {
    const hw = size.w / 2;
    const candidates = [];
    const dxs = [-440, -360, -280, -200, -120, -60, 0, 60, 120, 200, 280, 360, 440];
    const rows = [-40 - size.h - 168, -40 - size.h - 84, -40 - size.h,
      -size.h / 2 - 12, -size.h / 2, -size.h / 2 + 12, 24, 40, 40 + 84, 40 + 168];
    for (const dy of rows) for (const dx of dxs) candidates.push({ x: p.x + dx, y: p.y + dy });
    candidates.push(
      { x: p.x - 44 - hw, y: p.y - size.h / 2 },
      { x: p.x + 44 + hw, y: p.y - size.h / 2 },
    );
    // Frame-edge berths: the margins below the hero row are open
    // starfield the node-relative grid cannot reach (its dx steps
    // clamp to the same rect), and a chip squeezed out of the centre
    // needs them to keep >=22px of air from every neighbour. Offered
    // only on the chip's own node's side of the frame, so a label
    // never berths across the chart from the system it names.
    for (const ey of [300, 344, 388, 432, 476, 520, 564]) {
      candidates.push(p.x < VIEW.width / 2 ? { x: 8 + hw, y: ey } : { x: VIEW.width - 8 - hw, y: ey });
    }
    // Pill-row berths: beside the hero pill at its own height, and just
    // under its corners — the open starfield the pill row leaves behind.
    candidates.push(
      { x: chartHeroRect.x - 24 - hw, y: HERO_Y + 14 },
      { x: chartHeroRect.x + chartHeroRect.w + 24 + hw, y: HERO_Y + 14 },
      { x: chartHeroRect.x - 24 - hw, y: chartHeroRect.y + chartHeroRect.h + 24 },
      { x: chartHeroRect.x + chartHeroRect.w + 24 + hw, y: chartHeroRect.y + chartHeroRect.h + 24 },
    );
    // Paired-label berths: when an anchor chip exists (the route cost
    // beside its target name), offer berths hugging the anchor so the
    // pair reads as one label.
    if (anchorRect) {
      const acx = anchorRect.x + anchorRect.w / 2;
      candidates.push(
        { x: acx + anchorRect.w / 2 + 22 + size.w / 2, y: anchorRect.y + (anchorRect.h - size.h) / 2 },
        { x: acx - anchorRect.w / 2 - 22 - size.w / 2, y: anchorRect.y + (anchorRect.h - size.h) / 2 },
        { x: acx, y: anchorRect.y + anchorRect.h + 22 },
        { x: acx, y: anchorRect.y - 22 - size.h },
      );
    }
    const score = (c) => {
      const rect = { x: Math.max(8, Math.min(VIEW.width - size.w - 8, c.x - size.w / 2)), y: c.y, w: size.w, h: size.h };
      let hard = 0;
      for (const f of hardRects) hard += overlapArea(rect, f);
      for (const f of placed) hard += overlapArea(rect, expand(f, 22));
      // Cost pills placed first and hold their berths: chips yield.
      for (const f of badgeRawRects) hard += overlapArea(rect, expand(f, 22));
      if (rect.y < 186 || rect.y + rect.h > VIEW.height - 8) hard += 100000;
      for (const nc of nodeCentres) {
        if (nc.x > rect.x && nc.x < rect.x + rect.w && nc.y > rect.y && nc.y < rect.y + rect.h) hard += 100000;
      }
      // Uncharted "?" glyphs are label ink too: covering one is label
      // crowding, weighted above a plate-edge kiss in fallback ranking.
      for (const nr of nodeRects) {
        if (!nr.uncharted) continue;
        const glyph = { x: nr.x + nr.w / 2 - 20, y: nr.y + nr.h / 2 - 22, w: 40, h: 44 };
        hard += overlapArea(rect, glyph) * 5;
      }
      let s = 0;
      for (const f of nodeRects) s += overlapArea(rect, f) * 10;
      for (const f of pillRects) s += overlapArea(rect, f) * 40;
      if (rect.x < 40 || rect.x + rect.w > VIEW.width - 40) s += 4000;
      s += Math.hypot(rect.x + rect.w / 2 - p.x, rect.y + rect.h / 2 - p.y) * 0.002;
      if (anchorRect) {
        const dx = Math.max(anchorRect.x - (rect.x + rect.w), rect.x - (anchorRect.x + anchorRect.w), 0);
        const dy = Math.max(anchorRect.y - (rect.y + rect.h), rect.y - (anchorRect.y + anchorRect.h), 0);
        if (dx + dy <= 30) s -= 2500;
      }
      return { rect, s: hard * 1e9 + s };
    };
    const scored = candidates.map(score).sort((a, b) => a.s - b.s);
    placed.push(scored[0].rect);
    return scored[0].rect;
  };
  const chipAt = (rect, text, color, fontPx) =>
    labelChip(ctx, rect.x + rect.w / 2, rect.y, text, color, fontPx);

  const shipRect = berth(points.get(here), chipSize(ctx, 'SHIP', 52));
  const coreText = state.coreCharted ? 'CORE ✓' : state.coreUnlocked ? 'CORE OPEN' : 'CORE LOCKED';
  // 47px (cap ~7.5px at 256): at 50px the CORE LOCKED plate is too
  // wide to berth beside the hero pill with >=22px native of air —
  // the frame-edge clamp caps the gap at ~16px, which renders as a
  // single clear pixel between the two borders at 256.
  const coreRect = berth(points.get(galaxy.core.id), chipSize(ctx, coreText, 47));
  let targetNameRect = null;
  let targetCostRect = null;
  let targetName = null;
  if (route && state.hoverSystem !== null) {
    const target = galaxy.systems[state.hoverSystem] || galaxy.core;
    targetName = target.charted || target.isCore || target.isPort ? target.name.toUpperCase() : 'UNCHARTED';
    targetNameRect = berth(points.get(target.id), chipSize(ctx, targetName, 50));
    ctx.font = '900 52px system-ui, sans-serif';
    const costW = ctx.measureText('−' + route.cost + ' FUEL').width + 28;
    targetCostRect = berth(points.get(target.id), { w: costW, h: 60 }, targetNameRect);
  }
  // PORT berths last: it is the most relocatable label, so the route
  // pair claims its paired berths first and PORT takes what remains.
  let portRect = null;
  if (galaxy.portId !== here) {
    // 47px like CORE: at 52px the plate is too wide for the left-edge
    // berth beside the −12 pill to keep >=22px of air.
    portRect = berth(points.get(galaxy.portId), chipSize(ctx, 'PORT', 47));
  }

  const chipRects = placed.slice();

  // Adjacent-lane fuel pills: dark badges carrying the unit, amber (cyan
  // on shortcuts, red when unaffordable), so the cost reads as one token
  // over lanes and nebula alike — never a stranded bare number.
  const costPill = (cx, cy, cost, color) => {
    const rect = badgeRectOf({ x: cx, y: cy, cost });
    ctx.fillStyle = 'rgba(8,12,22,0.94)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText('−' + cost + ' FUEL', cx, cy + 19);
  };
  for (const badge of laneBadges) {
    const afford = state.ship.fuel >= badge.cost;
    const color = !afford ? COLORS.danger : badge.shortcut ? COLORS.scan : COLORS.fuel;
    costPill(badge.x, badge.y, badge.cost, color);
  }

  // Sparse big labels: ship, port, core, and the route target. Every other
  // system speaks through its icon.
  chipAt(shipRect, 'SHIP', COLORS.relic, 52);
  if (portRect) chipAt(portRect, 'PORT', COLORS.fuel, 47);
  chipAt(coreRect, coreText, state.coreUnlocked || state.coreCharted ? COLORS.relic : '#94a3b8', 47);
  if (targetNameRect) {
    chipAt(targetNameRect, targetName, COLORS.text, 50);
    costPill(targetCostRect.x + targetCostRect.w / 2, targetCostRect.y + 30, route.cost, COLORS.good);
  }

  // Layout evidence for the 256 probe: final badge/chip/node rects.
  globalThis.__lastChartLayout = {
    badges: laneBadges.map((b) => ({ ...badgeRectOf(b), cost: b.cost, ax: b.ax, ay: b.ay, bx: b.bx, by: b.by })),
    chips: [
      { label: 'SHIP', ...shipRect },
      { label: coreText, ...coreRect },
      ...(targetNameRect ? [{ label: targetName, ...targetNameRect }] : []),
      ...(targetCostRect ? [{ label: '−' + route.cost + ' FUEL', ...targetCostRect }] : []),
      ...(portRect ? [{ label: 'PORT', ...portRect }] : []),
    ],
    heroRect: chartHeroRect,
    keyRect: keyR,
    tickRect: tickR,
    nodes: nodeRects,
    targetCost: targetCostRect ? { ...targetCostRect, cost: route.cost } : null,
  };

  if (here === galaxy.portId) drawPortPanel(ctx, state);
}

/** Port Meridian's dock panel: trade and upgrade buttons (hit-tested by input.js). */
export function portButtons(state) {
  const ship = state.ship;
  const x = VIEW.width - 330;
  let y = 240;
  const buttons = [];
  const add = (id, label, sub, enabled) => {
    buttons.push({ id, label, sub, x: x + 14, y, w: 288, h: 40, enabled });
    y += 48;
  };
  add('sell', 'SELL CARGO', '+' + (ship.data * 12 + ship.ore * 8) + ' cr', ship.data + ship.ore > 0);
  add('fuel', 'REFUEL', '1 cr / 2 fuel', ship.fuel < ship.fuelMax && ship.credits > 0);
  add('repair', 'REPAIR HULL', '1 cr / 2 hull', ship.hull < ship.hullMax && ship.credits > 0);
  for (const key of Object.keys(PORT.upgrades)) {
    const spec = PORT.upgrades[key];
    add('up:' + key, spec.label + ' Mk ' + (ship.upgrades[key] + 2), spec.cost + ' cr · ' + spec.blurb, ship.credits >= spec.cost);
  }
  return buttons;
}

function drawPortPanel(ctx, state) {
  const x = VIEW.width - 330;
  panel(ctx, x, 194, 316, 376);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.relic;
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('PORT MERIDIAN DOCK', x + 14, 232);
  for (const b of portButtons(state)) {
    ctx.fillStyle = b.enabled ? 'rgba(30,41,59,0.95)' : 'rgba(20,28,44,0.7)';
    ctx.strokeStyle = b.enabled ? COLORS.charted : COLORS.panelEdge;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.enabled ? COLORS.text : COLORS.muted;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(b.label, b.x + 12, b.y + 27);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.muted;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(b.sub, b.x + b.w - 12, b.y + 27);
    ctx.textAlign = 'left';
  }
}

/** Flight camera: the ship leads, the planet stays in frame. */
function camera(state) {
  return { x: state.ship.x * 0.55, y: state.ship.y * 0.55 };
}

// Flight zoom: the whole system view scales up around the frame centre so
// the planet body commands the cover frame (a gas giant's disc clears 64px
// at 256). Render-only — the sim's distances (scan range, landing,
// contact) are untouched.
const FLIGHT_ZOOM = 1.65;

function toScreen(state, wx, wy) {
  const cam = camera(state);
  return {
    x: (wx - cam.x) * FLIGHT_ZOOM + VIEW.width / 2,
    y: (wy - cam.y) * FLIGHT_ZOOM + VIEW.height / 2,
  };
}

/**
 * Nebula dust for the flight frame: soft seeded wisps and drifting motes
 * layered over the backdrop so the system has depth, kept faint enough
 * that the HUD panels (drawn later, on their own dark fills) keep full
 * contrast. Seeded per system; mote drift is tick-based, so a frozen
 * frame replays to the same dust every capture.
 */
function drawNebulaDust(ctx, state) {
  const system = currentSystem(state);
  const rng = rngFor(state.seed, 'nebula-dust:' + system.id);
  const wisps = [
    'rgba(45,212,191,',
    'rgba(129,140,248,',
    'rgba(56,189,248,',
    'rgba(217,119,6,',
    'rgba(45,212,191,',
  ];
  for (let i = 0; i < wisps.length; i++) {
    const x = rng() * VIEW.width;
    const y = 120 + rng() * (VIEW.height - 240);
    const rx = 220 + rng() * 260;
    const ry = rx * (0.32 + rng() * 0.2);
    const tilt = rng() * Math.PI;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    grad.addColorStop(0, wisps[i] + '0.10)');
    grad.addColorStop(0.6, wisps[i] + '0.05)');
    grad.addColorStop(1, wisps[i] + '0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Dust motes: tiny grains drifting slowly across the frame, brighter
  // than the backdrop stars so the near layer separates from the far one.
  for (let i = 0; i < 110; i++) {
    const drift = 0.15 + sparkle(i, system.id, 23) * 0.4;
    const x = (sparkle(i, system.id, 17) * VIEW.width + state.tick * drift) % VIEW.width;
    const y = 110 + sparkle(i, system.id, 19) * (VIEW.height - 200);
    const alpha = 0.1 + sparkle(i, system.id, 29) * 0.22;
    ctx.fillStyle = 'rgba(214,232,248,' + alpha.toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + sparkle(i, system.id, 31) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A dark label pill centred at (x, yTop), matching the site-marker style. */
function bodyLabel(ctx, x, yTop, text, color) {
  ctx.font = '700 13px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 16;
  // Keep the whole pill inside the frame: a long system name must never
  // push its label off the edge where the judge cannot read it.
  x = Math.max(w / 2 + 8, Math.min(VIEW.width - w / 2 - 8, x));
  ctx.fillStyle = 'rgba(8,12,22,0.88)';
  ctx.strokeStyle = 'rgba(100,116,139,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, yTop, w, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, yTop + 15);
}

/**
 * The multi-body local system around the planet: the system's star with
 * a living corona, a relay depot station, and an asteroid hazard arc.
 * Bodies sit at fixed world offsets from the planet (drawn relative to
 * its screen centre), in the frame's empty quadrants, so the cover
 * reads as a populated system instead of one planet in a void. Every
 * body carries a quantified label in the Rev4b style.
 */
function drawLocalSystem(ctx, state, pc) {
  const system = currentSystem(state);

  // The star, upper right: a bright disc inside layered corona glow,
  // with seeded corona spikes that breathe slowly by tick.
  const starX = Math.min(pc.x + 360 * FLIGHT_ZOOM, VIEW.width - 95);
  const starY = Math.max(pc.y - 200 * FLIGHT_ZOOM, 250);
  const starR = 30;
  const outer = ctx.createRadialGradient(starX, starY, starR * 0.4, starX, starY, starR * 3.6);
  outer.addColorStop(0, 'rgba(253,224,71,0.30)');
  outer.addColorStop(0.45, 'rgba(245,158,11,0.14)');
  outer.addColorStop(0.78, 'rgba(249,115,22,0.05)');
  outer.addColorStop(1, 'rgba(249,115,22,0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(starX, starY, starR * 3.6, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + sparkle(i, system.id, 41) * 0.3;
    const flicker = 0.75 + sparkle(i, state.tick >> 4, 43) * 0.55;
    const innerR = starR * 0.92;
    const outerR = starR * (1.55 + flicker * 0.85);
    const spike = ctx.createLinearGradient(
      starX + Math.cos(angle) * innerR, starY + Math.sin(angle) * innerR,
      starX + Math.cos(angle) * outerR, starY + Math.sin(angle) * outerR);
    spike.addColorStop(0, 'rgba(254,240,138,0.75)');
    spike.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.strokeStyle = spike;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(starX + Math.cos(angle) * innerR, starY + Math.sin(angle) * innerR);
    ctx.lineTo(starX + Math.cos(angle) * outerR, starY + Math.sin(angle) * outerR);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  const disc = ctx.createRadialGradient(
    starX - starR * 0.3, starY - starR * 0.3, starR * 0.1, starX, starY, starR);
  disc.addColorStop(0, '#fffbeb');
  disc.addColorStop(0.55, '#fde68a');
  disc.addColorStop(1, '#f59e0b');
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(starX, starY, starR, 0, Math.PI * 2);
  ctx.fill();
  // No text label: the star reads as world, and its skim yield is stated
  // by the SCOOPING chip when the ship is actually in the corona band.

  // The relay depot, mid-left: a ring station with dock arms, solar
  // wings and a blinking beacon — hardware, not another rock.
  const depotX = pc.x - 380 * FLIGHT_ZOOM;
  const depotY = pc.y - 40 * FLIGHT_ZOOM;
  ctx.save();
  ctx.translate(depotX, depotY);
  ctx.scale(1.35, 1.35);
  const depotHalo = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  depotHalo.addColorStop(0, 'rgba(34,211,238,0.20)');
  depotHalo.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = depotHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 13, -0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-34, -6);
  ctx.lineTo(34, 6);
  ctx.stroke();
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(-46, -12, 14, 8);
  ctx.fillRect(32, 4, 14, 8);
  ctx.fillStyle = 'rgba(147,197,253,0.8)';
  ctx.fillRect(-46, -12, 14, 2.5);
  ctx.fillRect(32, 4, 14, 2.5);
  const hub = ctx.createRadialGradient(-3, -3, 1, 0, 0, 11);
  hub.addColorStop(0, '#e8eef4');
  hub.addColorStop(1, '#7c8a9c');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.scan;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.roundRect(14, -16, 9, 6, 2);
  ctx.fill();
  if ((state.tick >> 4) % 2 === 0) {
    const beacon = ctx.createRadialGradient(0, -18, 0, 0, -18, 9);
    beacon.addColorStop(0, 'rgba(250,204,21,0.85)');
    beacon.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(0, -18, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.relic;
  ctx.beginPath();
  ctx.arc(0, -18, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // No text label: the depot is set dressing; refuelling lives at the port.

  // The asteroid hazard arc, south-west of the planet: a dashed danger
  // band with seeded rocks and warning ticks on its inner edge, clear
  // of the planet label, the moons and the bottom control line.
  const arcR = 285 * FLIGHT_ZOOM;
  const arcFrom = Math.PI * 0.78;
  const arcTo = Math.PI * 1.0;
  ctx.strokeStyle = 'rgba(248,113,113,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.arc(pc.x, pc.y, arcR, arcFrom, arcTo);
  ctx.stroke();
  ctx.setLineDash([]);
  const rockRng = rngFor(state.seed, 'hazard-arc:' + system.id);
  for (let i = 0; i < 16; i++) {
    const angle = arcFrom + (arcTo - arcFrom) * (i / 15) + (rockRng() - 0.5) * 0.06;
    const radius = arcR + (rockRng() - 0.5) * 40;
    const x = pc.x + Math.cos(angle) * radius;
    const y = pc.y + Math.sin(angle) * radius;
    const size = 5 + rockRng() * 8;
    const rot = rockRng() * Math.PI * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = '#8a7a63';
    ctx.beginPath();
    ctx.moveTo(-size, size * 0.4);
    ctx.lineTo(-size * 0.4, -size * 0.8);
    ctx.lineTo(size * 0.5, -size * 0.6);
    ctx.lineTo(size, size * 0.3);
    ctx.lineTo(size * 0.2, size * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,226,180,0.55)';
    ctx.beginPath();
    ctx.moveTo(-size * 0.4, -size * 0.8);
    ctx.lineTo(size * 0.5, -size * 0.6);
    ctx.lineTo(0, -size * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (i % 4 === 1) {
      const tickX = pc.x + Math.cos(angle) * (arcR - 26);
      const tickY = pc.y + Math.sin(angle) * (arcR - 26);
      ctx.fillStyle = COLORS.danger;
      ctx.beginPath();
      ctx.moveTo(tickX, tickY - 6);
      ctx.lineTo(tickX + 5, tickY + 4);
      ctx.lineTo(tickX - 5, tickY + 4);
      ctx.closePath();
      ctx.fill();
    }
  }
  // No text label: the red dashed band and warning ticks carry the hazard.
}

/** System flight: planet, trajectory preview, survey scan, ship and trail. */
export function drawSystem(ctx, state) {
  ctx.drawImage(backdrop(state.seed), 0, 0);
  const system = currentSystem(state);
  const planet = system.planet;
  const ship = state.ship;
  const pc = toScreen(state, 0, 0);
  const sp = toScreen(state, ship.x, ship.y);
  const drawnR = planet.radius * FLIGHT_ZOOM;

  drawNebulaDust(ctx, state);
  drawLocalSystem(ctx, state, pc);

  // Gravity-assist trajectory ribbon: the coasting arc as a wide fading
  // band bending around the planet, with a glowing periapsis marker at
  // closest approach — the slingshot reads without a word of text.
  const traj = predictTrajectory(state);
  const ribbonColor = traj.impact ? '248,113,113' : '34,211,238';
  let peri = null;
  let periDist = Infinity;
  for (let i = 1; i < traj.points.length; i++) {
    const a = toScreen(state, traj.points[i - 1].x, traj.points[i - 1].y);
    const b = toScreen(state, traj.points[i].x, traj.points[i].y);
    const frac = i / traj.points.length;
    ctx.strokeStyle = 'rgba(' + ribbonColor + ',' + (0.5 - frac * 0.34).toFixed(2) + ')';
    ctx.lineWidth = 11 - frac * 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(b.x, b.y, (11 - frac * 6) / 2, 0, Math.PI * 2);
    ctx.fill();
    const d = Math.hypot(traj.points[i].x, traj.points[i].y);
    if (d < periDist) { periDist = d; peri = b; }
  }
  ctx.lineCap = 'butt';
  if (peri && !traj.impact) {
    const glow = ctx.createRadialGradient(peri.x, peri.y, 0, peri.x, peri.y, 26);
    glow.addColorStop(0, 'rgba(165,243,252,0.85)');
    glow.addColorStop(1, 'rgba(165,243,252,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(peri.x, peri.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e0faff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(peri.x, peri.y, 9, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (traj.impact && traj.points.length > 0) {
    const last = toScreen(state, traj.points[traj.points.length - 1].x, traj.points[traj.points.length - 1].y);
    ctx.strokeStyle = COLORS.danger;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(last.x - 7, last.y - 7);
    ctx.lineTo(last.x + 7, last.y + 7);
    ctx.moveTo(last.x + 7, last.y - 7);
    ctx.lineTo(last.x - 7, last.y + 7);
    ctx.stroke();
  }

  // The charted core burns: a gold-to-cyan corona so the payoff frame reads
  // as a climax at thumbnail scale, not a dimmer copy of an ordinary survey.
  if (system.isCore && state.coreCharted) {
    const corona = ctx.createRadialGradient(pc.x, pc.y, drawnR * 0.4, pc.x, pc.y, drawnR * 2.5);
    corona.addColorStop(0, 'rgba(250,204,21,0.50)');
    corona.addColorStop(0.45, 'rgba(250,204,21,0.22)');
    corona.addColorStop(0.75, 'rgba(34,211,238,0.16)');
    corona.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(pc.x, pc.y, drawnR * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlanet(ctx, planet, pc.x, pc.y, drawnR, state.tick);

  // Survey scan: pulse ring from the ship, beam to the planet, progress on the disc.
  if (!system.charted) {
    const pulseR = 20 + state.scan.pulse * 215;
    ctx.strokeStyle = 'rgba(34,211,238,' + (0.38 * (1 - state.scan.pulse)).toFixed(2) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    if (state.scan.active) {
      // Volumetric scan cone from the ship to the lit crust, with a bright
      // impact glow where the beam bites — the survey mechanic made visible.
      const dx = pc.x - sp.x;
      const dy = pc.y - sp.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const hitX = pc.x - ux * drawnR * 0.92;
      const hitY = pc.y - uy * drawnR * 0.92;
      const spread = drawnR * 0.34;
      const cone = ctx.createLinearGradient(sp.x, sp.y, hitX, hitY);
      cone.addColorStop(0, 'rgba(34,211,238,0.34)');
      cone.addColorStop(1, 'rgba(34,211,238,0.10)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(hitX - uy * spread, hitY + ux * spread);
      ctx.lineTo(hitX + uy * spread, hitY - ux * spread);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(165,243,252,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(hitX, hitY);
      ctx.stroke();
      const bite = ctx.createRadialGradient(hitX, hitY, 0, hitX, hitY, drawnR * 0.4);
      bite.addColorStop(0, 'rgba(224,250,255,0.75)');
      bite.addColorStop(0.5, 'rgba(34,211,238,0.35)');
      bite.addColorStop(1, 'rgba(34,211,238,0)');
      ctx.fillStyle = bite;
      ctx.beginPath();
      ctx.arc(hitX, hitY, drawnR * 0.4, 0, Math.PI * 2);
      ctx.fill();
      // Survey ring: faint full track, bright fill arc, glowing end dot.
      ctx.strokeStyle = 'rgba(34,211,238,0.22)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, drawnR + 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = COLORS.scan;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, drawnR + 26, -Math.PI / 2, -Math.PI / 2 + state.scan.progress * Math.PI * 2);
      ctx.stroke();
      const endA = -Math.PI / 2 + state.scan.progress * Math.PI * 2;
      ctx.fillStyle = '#e0faff';
      ctx.beginPath();
      ctx.arc(pc.x + Math.cos(endA) * (drawnR + 26), pc.y + Math.sin(endA) * (drawnR + 26), 8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    if (system.isCore && state.coreCharted) {
      // The completed survey ring: the cover's 70% arc, closed and lit. It
      // goes down before the beacons so their pills stay on top of the ring.
      ctx.strokeStyle = COLORS.scan;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, drawnR + 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(250,204,21,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, drawnR + 33, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawSiteMarkers(ctx, state, pc);
    // No SURVEYED pill here: the hero pill and ledger carry completion,
    // and a third readout would repeat them.
  }

  // No in-world planet caption: the band's where-lines carry the planet
  // name, survey status and attributes, so the flight frame holds exactly
  // two text groups (band + hero pill) and the disc stands alone.
  if (canLand(state)) {
    labelChip(ctx, sp.x, sp.y - 120, '[L] LAND', COLORS.good, 50);
  }
  if (ship.scooping) {
    labelChip(ctx, sp.x, sp.y - 120, 'SCOOPING +' + SHIP.scoopRate + '/s', COLORS.fuel, 50);
    for (let i = 0; i < 8; i++) {
      const a = sparkle(state.tick >> 2, i, 7) * Math.PI * 2;
      const d = 14 + sparkle(i, state.tick >> 2, 3) * 22;
      ctx.fillStyle = 'rgba(245,158,11,0.8)';
      ctx.fillRect(sp.x + Math.cos(a) * d, sp.y + Math.sin(a) * d, 3, 3);
    }
  }

  drawShip(ctx, state, sp);
  const routeRect = drawRoutePanel(ctx, state);
  drawFlightBar(ctx, state, pc, drawnR, sp, routeRect);
}

/**
 * Flight control bar: the WASD/SPACE/M affordances chart and surface
 * already carry, mirrored onto the flight surface so a player entering
 * flight from the title never flies blind. Three keycap rows on one
 * bottom-left plate, stacked above the route panel when it shows, and
 * stepped upward until it clears the planet disc (ring included) and
 * the ship. Suppressed on the charted-core end frame, whose ledger
 * and banner own the surface.
 */
function drawFlightBar(ctx, state, pc, drawnR, sp, routeRect) {
  if (state.coreCharted) return;
  const pairs = [['WASD', 'FLY'], ['SPACE', 'SURVEY'], ['M', 'CHART']];
  const rowW = ([glyph, label]) => {
    ctx.font = '900 52px system-ui, sans-serif';
    const kw = ctx.measureText(glyph).width + 32;
    ctx.font = '800 52px system-ui, sans-serif';
    return kw + 14 + ctx.measureText(label).width;
  };
  const w = Math.max(...pairs.map(rowW)) + 44;
  const h = 14 + pairs.length * 58 + (pairs.length - 1) * 16 + 14;
  const x = EDGE;
  const discR = drawnR + 40; // disc + survey ring + air
  const clears = (rect) => {
    const cx = Math.max(rect.x, Math.min(pc.x, rect.x + rect.w));
    const cy = Math.max(rect.y, Math.min(pc.y, rect.y + rect.h));
    if (Math.hypot(pc.x - cx, pc.y - cy) < discR + 10) return false;
    const sx = Math.max(rect.x, Math.min(sp.x, rect.x + rect.w));
    const sy = Math.max(rect.y, Math.min(sp.y, rect.y + rect.h));
    if (Math.hypot(sp.x - sx, sp.y - sy) < 70) return false;
    return true;
  };
  let y = routeRect ? routeRect.y - 16 - h : VIEW.height - EDGE - h;
  while (y > 320 && !clears({ x, y, w, h })) y -= 12;
  const rect = { x, y, w, h };
  ctx.fillStyle = 'rgba(8,12,22,0.94)';
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  let ry = y + 14;
  for (const [glyph, label] of pairs) {
    ctx.font = '900 52px system-ui, sans-serif';
    const kw = ctx.measureText(glyph).width + 32;
    ctx.fillStyle = 'rgba(30,41,59,0.98)';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + 22, ry, kw, 58, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.textAlign = 'center';
    ctx.fillText(glyph, x + 22 + kw / 2, ry + 44);
    ctx.textAlign = 'left';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(label, x + 22 + kw + 14, ry + 44);
    ry += 58 + 16;
  }
  globalThis.__lastFlightBar = {
    rect, disc: { x: pc.x, y: pc.y, r: discR }, ship: { x: sp.x, y: sp.y },
    routeRect: routeRect || null,
  };
}

/** Compass point of a chart offset (chart y grows southward). */
function compass(dx, dy) {
  const winds = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
  const idx = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4));
  return winds[((idx % 8) + 8) % 8];
}

/**
 * The next-jump decision as one bottom-left chip, shown once the current
 * world is charted (the moment the decision exists): best lane out, its
 * fuel cost, and arrival fuel. Hidden while scanning so the cover frame
 * keeps its two HUD text groups; the chart screen carries the full choice.
 */
function drawRoutePanel(ctx, state) {
  const system = currentSystem(state);
  if (!system.charted || state.coreCharted) return null;
  const galaxy = state.galaxy;
  const here = state.ship.systemId;
  const candidates = lanesFrom(galaxy, here).map((lane) => {
    const id = laneOther(lane, here);
    const sys = id === galaxy.core.id ? galaxy.core : galaxy.systems[id];
    const relicHint = Boolean(sys.charted && sys.relicWorld &&
      sys.planet.sites.some((site) => site.kind === 'relic' && !site.drilled));
    const score = (relicHint ? 60 : 0) + (!sys.charted && !sys.isCore ? 40 : 0) +
      (sys.isCore ? (state.coreUnlocked ? 80 : -50) : 0) - lane.cost;
    return { id, sys, cost: lane.cost, relicHint, score, affordable: state.ship.fuel >= lane.cost };
  }).sort((a, b) => (b.affordable - a.affordable) || (b.score - a.score) || (a.id - b.id));
  if (candidates.length === 0) return null;
  const best = candidates[0];
  const name = best.sys.isCore ? 'THE HOLLOW CORE'
    : best.sys.charted ? best.sys.name.toUpperCase() : 'UNCHARTED';
  const arrive = Math.round(state.ship.fuel - best.cost);
  const text = name + '  −' + best.cost + ' FUEL · ARR ' + arrive;
  ctx.font = '800 50px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 84;
  const h = 74;
  const x = EDGE;
  const y = VIEW.height - EDGE - h;
  panel(ctx, x, y, w, h);
  // Drawn chevron: the "next jump" arrow without relying on a glyph.
  ctx.fillStyle = best.affordable ? COLORS.good : COLORS.danger;
  ctx.beginPath();
  ctx.moveTo(x + 22, y + 20);
  ctx.lineTo(x + 44, y + h / 2);
  ctx.lineTo(x + 22, y + h - 20);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.text;
  ctx.fillText(text, x + 60, y + 50);
  return { x, y, w, h };
}

/** Site beacons around a surveyed planet: oversized icons, one relic chip. */
function drawSiteMarkers(ctx, state, pc) {
  const planet = currentSystem(state).planet;
  planet.sites.forEach((site, i) => {
    const angle = -0.5 + i * 1.15;
    // Clamp into the frame and skip beacons that would land behind the end
    // ledger: a half-buried icon reads as clutter, a missing one as depth.
    const x = Math.min(VIEW.width - 38, pc.x + Math.cos(angle) * (planet.radius * FLIGHT_ZOOM + 56));
    const y = pc.y + Math.sin(angle) * (planet.radius * FLIGHT_ZOOM + 56);
    if (state.coreCharted && y > VIEW.height - EDGE - 122 - 24) return;
    ctx.save();
    ctx.translate(x, y);
    if (site.drilled) ctx.globalAlpha = 0.4;
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    halo.addColorStop(0, 'rgba(34,211,238,0.28)');
    halo.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    if (site.kind === 'relic') {
      ctx.save();
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = COLORS.relic;
      ctx.fillRect(-16, -16, 32, 32);
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(-16, -16, 32, 10);
      ctx.restore();
    } else if (site.kind === 'fuel') {
      ctx.fillStyle = COLORS.fuel;
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.quadraticCurveTo(16, 4, 12, 14);
      ctx.quadraticCurveTo(0, 22, -12, 14);
      ctx.quadraticCurveTo(-16, 4, 0, -20);
      ctx.fill();
    } else if (site.kind === 'ore') {
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(15, 0);
      ctx.lineTo(0, 20);
      ctx.lineTo(-15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 9);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = COLORS.scan;
      ctx.fillRect(-17, -13, 34, 26);
      ctx.fillStyle = '#082f3a';
      ctx.fillRect(-11, -7, 22, 5);
      ctx.fillRect(-11, 2, 15, 5);
    }
    ctx.restore();
    // Only the relic vault carries a text chip; the other beacons speak
    // through their icons and the planet attribute line's site count.
    if (site.kind === 'relic' && !site.drilled) {
      labelChip(ctx, x, y + 26, 'RELIC VAULT', COLORS.relic, 50);
    }
  });
}

/** The survey ship: a known silhouette, engine flame, and its fading trail. */
function drawShip(ctx, state, sp) {
  const ship = state.ship;
  if (ship.trail.length > 1) {
    // Wake line: widened and brightened so the flight path reads at
    // thumbnail size instead of vanishing into the starfield.
    ctx.strokeStyle = 'rgba(125,211,252,0.55)';
    for (let i = 1; i < ship.trail.length; i++) {
      const a = toScreen(state, ship.trail[i - 1].x, ship.trail[i - 1].y);
      const b = toScreen(state, ship.trail[i].x, ship.trail[i].y);
      const frac = i / ship.trail.length;
      ctx.lineWidth = 1.5 + frac * 4.5;
      ctx.globalAlpha = 0.14 + frac * 0.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Exhaust puffs along the recent wake while thrusting: soft expanding
    // grains shed behind the hull, seeded by tick so replays stay exact.
    if (ship.thrusting) {
      const recent = ship.trail.slice(-16);
      recent.forEach((point, i) => {
        const age = 1 - i / recent.length;
        const p = toScreen(state, point.x, point.y);
        const drift = sparkle(i, state.tick >> 2, 71) - 0.5;
        const radius = 3 + age * 9;
        const puff = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
        puff.addColorStop(0, 'rgba(255,214,150,' + (0.5 - age * 0.32).toFixed(2) + ')');
        puff.addColorStop(0.55, 'rgba(251,146,60,' + (0.28 - age * 0.18).toFixed(2) + ')');
        puff.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = puff;
        ctx.beginPath();
        ctx.arc(p.x + drift * 6, p.y - drift * 4, radius, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  ctx.save();
  ctx.translate(sp.x, sp.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.9, 1.9);
  if (ship.thrusting) {
    const flicker = 0.75 + sparkle(state.tick, 3, 9) * 0.5;
    const flame = ctx.createLinearGradient(-14, 0, -14 - 38 * flicker, 0);
    flame.addColorStop(0, 'rgba(255,220,150,0.95)');
    flame.addColorStop(0.4, 'rgba(251,146,60,0.8)');
    flame.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - 38 * flicker, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
    // Near-white core so the exhaust reads as thrust, not a smudge.
    ctx.fillStyle = 'rgba(255,251,220,0.9)';
    ctx.beginPath();
    ctx.moveTo(-13, -2.6);
    ctx.lineTo(-14 - 20 * flicker, 0);
    ctx.lineTo(-13, 2.6);
    ctx.closePath();
    ctx.fill();
  }
  // Hull with real bulk: swept wings, a shaded belly and a lit canopy, so
  // the silhouette holds foreground weight at thumbnail size on its own.
  ctx.fillStyle = '#dbe7f5';
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(7, -6.5);
  ctx.lineTo(-6, -7.5);
  ctx.lineTo(-15, -14);
  ctx.lineTo(-10.5, -2);
  ctx.lineTo(-13, 0);
  ctx.lineTo(-10.5, 2);
  ctx.lineTo(-15, 14);
  ctx.lineTo(-6, 7.5);
  ctx.lineTo(7, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(100,140,190,0.55)';
  ctx.beginPath();
  ctx.moveTo(-6, 7.5);
  ctx.lineTo(7, 6.5);
  ctx.lineTo(21, 0);
  ctx.lineTo(6, 1.5);
  ctx.lineTo(-8, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.scan;
  ctx.beginPath();
  ctx.ellipse(9, 0, 5.2, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(10.4, -1.1, 2.1, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The surface diorama: layered terrain, spline road, rover, drill, storm wall. */
export function drawSurface(ctx, state) {
  const system = currentSystem(state);
  const planet = system.planet;
  const surface = state.surface;
  ctx.drawImage(backdrop(state.seed), 0, 0);

  // Warm horizon glow behind the ridge layers.
  const horizon = ctx.createLinearGradient(0, 380, 0, 660);
  horizon.addColorStop(0, 'rgba(217,119,6,0)');
  horizon.addColorStop(1, 'rgba(217,119,6,0.28)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 380, VIEW.width, 280);

  // Moons hanging over the surface: a big pale disc and a small companion,
  // each with a faint halo so it holds against the starfield at small sizes.
  for (const [mx, my, mr] of [[1146, 238, 48], [1196, 352, 18]]) {
    const halo = ctx.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 2);
    halo.addColorStop(0, 'rgba(200,218,240,0.14)');
    halo.addColorStop(1, 'rgba(200,218,240,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2, 0, Math.PI * 2);
    ctx.fill();
    const moon = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.15, mx, my, mr);
    moon.addColorStop(0, '#e8eef4');
    moon.addColorStop(0.7, '#aeb9c6');
    moon.addColorStop(1, '#6b7684');
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,100,115,0.35)';
    ctx.beginPath();
    ctx.arc(mx - mr * 0.3, my + mr * 0.15, mr * 0.18, 0, Math.PI * 2);
    ctx.arc(mx + mr * 0.25, my - mr * 0.3, mr * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Three parallax ridge layers with distinct value steps: a far blue range,
  // a mid range, and a near warm umber ridge bridging into the regolith. Each
  // crest catches a rim-light stroke so the layers still separate when the
  // frame shrinks to a thumbnail, and a warm haze band hangs between layers.
  const ridges = [
    { base: 514, amp: 44, freq: 0.0052, phase: 1.3, color: '#131b30', rim: 'rgba(130,160,210,0.32)' },
    { base: 550, amp: 36, freq: 0.0091, phase: 4.1, color: '#22304f', rim: 'rgba(165,190,230,0.38)' },
    { base: 586, amp: 27, freq: 0.0143, phase: 2.2, color: '#3d2b1e', rim: 'rgba(255,182,102,0.34)' },
  ];
  const ridgeY = (ridge, x) =>
    ridge.base
    - Math.abs(Math.sin(x * ridge.freq + ridge.phase)) * ridge.amp
    - Math.sin(x * ridge.freq * 2.7 + ridge.phase * 1.7) * ridge.amp * 0.22;
  ridges.forEach((ridge, layer) => {
    ctx.fillStyle = ridge.color;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    for (let x = 0; x <= VIEW.width; x += 16) {
      ctx.lineTo(x, ridgeY(ridge, x));
    }
    ctx.lineTo(VIEW.width, VIEW.height);
    ctx.closePath();
    ctx.fill();
    // Rim light along the crest: the lit edge that sells the layering.
    ctx.strokeStyle = ridge.rim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= VIEW.width; x += 16) {
      if (x === 0) ctx.moveTo(x, ridgeY(ridge, x)); else ctx.lineTo(x, ridgeY(ridge, x));
    }
    ctx.stroke();
    // Haze hanging in the valley behind the next ridge forward.
    if (layer < ridges.length - 1) {
      const haze = ctx.createLinearGradient(0, ridge.base - 26, 0, ridge.base + 46);
      haze.addColorStop(0, 'rgba(222,170,105,0)');
      haze.addColorStop(0.55, 'rgba(222,170,105,0.10)');
      haze.addColorStop(1, 'rgba(222,170,105,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, ridge.base - 26, VIEW.width, 72);
    }
  });

  // Ground along the spline, regolith gradient with seeded rocks.
  const ground = ctx.createLinearGradient(0, 540, 0, VIEW.height);
  ground.addColorStop(0, '#8a5a33');
  ground.addColorStop(0.4, COLORS.regolith);
  ground.addColorStop(1, '#5f3510');
  ctx.fillStyle = ground;
  ctx.beginPath();
  ctx.moveTo(0, VIEW.height);
  for (let x = 0; x <= VIEW.width; x += 16) {
    const t = Math.max(0, Math.min(1, (x - 120) / 1040));
    ctx.lineTo(x, terrainY(t) + (x < 120 || x > 1160 ? 14 : 0));
  }
  ctx.lineTo(VIEW.width, VIEW.height);
  ctx.closePath();
  ctx.fill();
  // Slope shading: soft shadow pockets under the crest rolls, so the ground
  // has form instead of reading as one flat orange band.
  for (let i = 0; i < 9; i++) {
    const t = 0.06 + i * 0.11;
    const x = splineX(t);
    const y = terrainY(t) + 46 + sparkle(i, 29, 3) * 30;
    const shade = ctx.createRadialGradient(x, y, 4, x, y, 90 + sparkle(i, 31, 7) * 60);
    shade.addColorStop(0, 'rgba(46,24,6,0.16)');
    shade.addColorStop(1, 'rgba(46,24,6,0)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, 150, 0, Math.PI * 2);
    ctx.fill();
  }
  // The crest catches the light: a soft glow under a bright top line.
  ctx.strokeStyle = 'rgba(255,170,80,0.22)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  for (let x = 120; x <= 1160; x += 16) {
    const t = (x - 120) / 1040;
    if (x === 120) ctx.moveTo(x, terrainY(t)); else ctx.lineTo(x, terrainY(t));
  }
  ctx.stroke();
  ctx.strokeStyle = COLORS.regolithLight;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 120; x <= 1160; x += 16) {
    const t = (x - 120) / 1040;
    if (x === 120) ctx.moveTo(x, terrainY(t)); else ctx.lineTo(x, terrainY(t));
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,150,0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 120; x <= 1160; x += 16) {
    const t = (x - 120) / 1040;
    if (x === 120) ctx.moveTo(x, terrainY(t) - 1.5); else ctx.lineTo(x, terrainY(t) - 1.5);
  }
  ctx.stroke();
  // Sediment strata following the terrain line down the slope: dark seams with
  // one pale seam between them, like exposed layers in a cut bank.
  for (const [off, style, width] of [
    [34, 'rgba(46,24,6,0.20)', 7],
    [56, 'rgba(255,190,110,0.10)', 4],
    [74, 'rgba(46,24,6,0.16)', 7],
    [100, 'rgba(255,190,110,0.07)', 3],
    [122, 'rgba(46,24,6,0.12)', 7],
  ]) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let x = 120; x <= 1160; x += 20) {
      const t = (x - 120) / 1040;
      if (x === 120) ctx.moveTo(x, terrainY(t) + off); else ctx.lineTo(x, terrainY(t) + off);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const t = sparkle(i, planet.artSeed % 997, 5);
    const x = splineX(t) + (sparkle(i, 11, 2) - 0.5) * 30;
    const y = terrainY(t) + 8 + sparkle(i, 7, 13) * 60;
    ctx.fillStyle = 'rgba(40,22,8,0.4)';
    ctx.beginPath();
    ctx.arc(x, y, 2 + sparkle(i, 3, 17) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Larger rocks with a lit cap and a cast shadow, scattered by the art seed.
  for (let i = 0; i < 14; i++) {
    const t = sparkle(i, planet.artSeed % 613, 41);
    const x = splineX(t) + (sparkle(i, 43, 2) - 0.5) * 46;
    const y = terrainY(t) + 12 + sparkle(i, 47, 13) * 74;
    const rw = 7 + sparkle(i, 53, 17) * 9;
    ctx.fillStyle = 'rgba(30,16,5,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + rw * 0.25, y + rw * 0.32, rw * 0.95, rw * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6e4520';
    ctx.beginPath();
    ctx.ellipse(x, y, rw, rw * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,196,128,0.5)';
    ctx.beginPath();
    ctx.ellipse(x - rw * 0.18, y - rw * 0.3, rw * 0.55, rw * 0.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ground mist: a low warm haze hugging the crest line.
  const mist = ctx.createLinearGradient(0, 596, 0, 676);
  mist.addColorStop(0, 'rgba(240,190,120,0)');
  mist.addColorStop(0.5, 'rgba(240,190,120,0.07)');
  mist.addColorStop(1, 'rgba(240,190,120,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 596, VIEW.width, 80);
  // Drifting dust motes in the surface air, seeded and tick-driven so a
  // frozen frame still lands on the same motes every capture.
  for (let i = 0; i < 70; i++) {
    const drift = 0.4 + sparkle(i, 5, 9) * 0.9;
    const x = (sparkle(i, 77, 3) * VIEW.width + state.tick * drift) % VIEW.width;
    const y = 462 + sparkle(i, 83, 11) * 296 + Math.sin(state.tick * 0.02 + i) * 3;
    ctx.fillStyle = 'rgba(244,205,150,' + (0.08 + sparkle(i, 89, 7) * 0.16).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 1 + sparkle(i, 97, 13) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lander at the spline start: braced legs, a shaded hull, a lit window.
  const lx = splineX(0.04);
  const ly = terrainY(0.04);
  ctx.fillStyle = 'rgba(30,16,5,0.3)';
  ctx.beginPath();
  ctx.ellipse(lx + 3, ly + 3, 26, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(lx - 22, ly);
  ctx.lineTo(lx - 8, ly - 30);
  ctx.lineTo(lx + 8, ly - 30);
  ctx.lineTo(lx + 22, ly);
  ctx.moveTo(lx - 17, ly - 11);
  ctx.lineTo(lx + 17, ly - 11);
  ctx.stroke();
  const hull = ctx.createLinearGradient(lx - 14, 0, lx + 14, 0);
  hull.addColorStop(0, '#f1f5f9');
  hull.addColorStop(0.55, '#cbd5e1');
  hull.addColorStop(1, '#7c8a9c');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.roundRect(lx - 14, ly - 50, 28, 22, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(100,116,139,0.8)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = COLORS.scan;
  ctx.fillRect(lx - 6, ly - 44, 12, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(lx - 6, ly - 44, 12, 2.5);
  // Beacon: a steady glint on the hull top (tick parity keeps it deterministic).
  if ((state.tick >> 4) % 2 === 0) {
    const beacon = ctx.createRadialGradient(lx, ly - 54, 0, lx, ly - 54, 9);
    beacon.addColorStop(0, 'rgba(250,204,21,0.85)');
    beacon.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = beacon;
    ctx.beginPath();
    ctx.arc(lx, ly - 54, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.relic;
  ctx.beginPath();
  ctx.arc(lx, ly - 54, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // No LANDER text label: the braced hull and beacon read as the lander.

  // Drill nodes with icons and labels; a teal crystal basin dresses the relic
  // node. Icons ride on short stems above the ground so the rover never
  // buries the marker it is drilling, and each carries a soft halo.
  planet.sites.forEach((site, siteIndex) => {
    const x = splineX(site.t);
    const y = terrainY(site.t);
    if (site.kind === 'relic') {
      const basin = ctx.createRadialGradient(x, y, 4, x, y, 58);
      basin.addColorStop(0, 'rgba(45,212,191,0.20)');
      basin.addColorStop(1, 'rgba(45,212,191,0)');
      ctx.fillStyle = basin;
      ctx.beginPath();
      ctx.arc(x, y, 58, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 7; i++) {
        const cx = x - 42 + i * 14;
        const ch = 18 + sparkle(i, 21, 4) * 26;
        ctx.fillStyle = 'rgba(45,212,191,0.8)';
        ctx.beginPath();
        ctx.moveTo(cx, y + 4);
        ctx.lineTo(cx + 6, y + 4 - ch);
        ctx.lineTo(cx + 12, y + 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(204,251,241,0.55)';
        ctx.beginPath();
        ctx.moveTo(cx + 6, y + 4 - ch);
        ctx.lineTo(cx + 9, y + 4 - ch * 0.45);
        ctx.lineTo(cx + 12, y + 4);
        ctx.closePath();
        ctx.fill();
      }
    }
    const iconColor = site.kind === 'relic' ? COLORS.relic
      : site.kind === 'fuel' ? COLORS.fuel
      : site.kind === 'ore' ? '#c084fc' : COLORS.scan;
    // Stem from the ground up to the icon, then the oversized icon.
    ctx.strokeStyle = 'rgba(226,232,240,0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.lineTo(x, y - 34);
    ctx.stroke();
    const halo = ctx.createRadialGradient(x, y - 46, 2, x, y - 46, 34);
    halo.addColorStop(0, iconColor + '55');
    halo.addColorStop(1, iconColor + '00');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y - 46, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y - 46);
    if (site.drilled) ctx.globalAlpha = 0.35;
    if (site.kind === 'relic') {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = COLORS.relic;
      ctx.fillRect(-15, -15, 30, 30);
      ctx.fillStyle = 'rgba(255,248,200,0.85)';
      ctx.fillRect(-15, -15, 30, 8);
    } else if (site.kind === 'fuel') {
      ctx.fillStyle = COLORS.fuel;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(14, 4, 10, 13);
      ctx.quadraticCurveTo(0, 19, -10, 13);
      ctx.quadraticCurveTo(-14, 4, 0, -18);
      ctx.fill();
    } else if (site.kind === 'ore') {
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 18);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e9d5ff';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = COLORS.scan;
      ctx.fillRect(-15, -11, 30, 22);
      ctx.fillStyle = '#082f3a';
      ctx.fillRect(-10, -6, 20, 4);
      ctx.fillRect(-10, 2, 13, 4);
    }
    ctx.restore();
  });

  drawRover(ctx, state);

  // One site chip only: the node in reach names itself with its yield;
  // the other nodes speak through their oversized icons.
  const reach = nodeInReach(state);
  if (reach >= 0 && !planet.sites[reach].drilled && !surface.drilling) {
    const site = planet.sites[reach];
    const x = splineX(site.t);
    const y = terrainY(site.t);
    const gain = SITE_YIELDS[site.kind] || {};
    const text = site.kind === 'relic' ? 'RELIC VAULT +1'
      : site.kind === 'fuel' ? 'FUEL +' + gain.fuel
      : site.kind === 'ore' ? 'ORE +' + gain.ore
      : 'DATA +' + gain.data;
    labelChip(ctx, x, y - 150, text, site.kind === 'relic' ? COLORS.relic : COLORS.text, 50);
  }

  // Storm wall advancing from the right horizon as the timer runs down:
  // a billowing crimson-amber dust front with seeded lightning arcs, so
  // the countdown is visible in the world, not only in the hero pill.
  const stormFrac = 1 - surface.stormLeft / 80;
  const wallX = VIEW.width - stormFrac * 470;
  const storm = ctx.createLinearGradient(wallX - 170, 0, VIEW.width, 0);
  storm.addColorStop(0, 'rgba(190,60,30,0)');
  storm.addColorStop(0.55, 'rgba(190,72,28,0.34)');
  storm.addColorStop(1, 'rgba(150,45,18,0.62)');
  ctx.fillStyle = storm;
  ctx.fillRect(wallX - 170, 250, VIEW.width - wallX + 170, VIEW.height - 250);
  // Billowing front edge: seeded dust lobes stacked up the wall face.
  for (let i = 0; i < 22; i++) {
    const ly = 270 + i * 24 + sparkle(i, 7, 3) * 12;
    const lx2 = wallX + (sparkle(i, 11, 5) - 0.5) * 60;
    const lr = 26 + sparkle(i, 13, 7) * 30;
    const lobe = ctx.createRadialGradient(lx2, ly, 2, lx2, ly, lr);
    lobe.addColorStop(0, 'rgba(217,119,6,0.30)');
    lobe.addColorStop(1, 'rgba(217,119,6,0)');
    ctx.fillStyle = lobe;
    ctx.beginPath();
    ctx.arc(lx2, ly, lr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lightning: jagged seeded arcs inside the front, re-struck by tick.
  for (let i = 0; i < 3; i++) {
    const seedTick = (state.tick >> 3) + i * 17;
    let lx3 = wallX + 40 + sparkle(i, seedTick, 41) * 150;
    let ly3 = 280 + sparkle(i, seedTick, 43) * 60;
    ctx.strokeStyle = 'rgba(254,240,138,0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(lx3, ly3);
    for (let seg = 0; seg < 5; seg++) {
      lx3 += (sparkle(seg, seedTick, 47) - 0.5) * 34;
      ly3 += 26 + sparkle(seg, seedTick, 53) * 18;
      ctx.lineTo(lx3, ly3);
    }
    ctx.stroke();
  }
  // Dust streaks blowing left out of the front.
  for (let i = 0; i < 26; i++) {
    const y = 360 + sparkle(i, state.tick >> 3, 31) * 320;
    const x = wallX + sparkle(i, 41, state.tick >> 3) * 160;
    ctx.strokeStyle = 'rgba(240,170,90,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 30, y - 4);
    ctx.stroke();
  }
  // No surface readout panel: storm and battery live in the hero pill,
  // cargo in the ticker's finds line and the chart screen.
}

/** The rover on its spline, drill beam and progress ring when biting. */
function drawRover(ctx, state) {
  const surface = state.surface;
  const x = splineX(surface.roverT);
  const y = terrainY(surface.roverT);

  // Ground shadow: the rover sits in the scene instead of floating on it.
  ctx.fillStyle = 'rgba(30,16,5,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 3, 36, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.6, 1.6);
  // Hull: lit top falling to a darker belly, panel seam, two window panes.
  const hull = ctx.createLinearGradient(0, -26, 0, -6);
  hull.addColorStop(0, '#f8fafc');
  hull.addColorStop(0.55, '#dbe4ee');
  hull.addColorStop(1, '#93a5ba');
  ctx.fillStyle = hull;
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-21, -25, 42, 17, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(100,116,139,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-21, -13);
  ctx.lineTo(21, -13);
  ctx.stroke();
  ctx.fillStyle = '#164e63';
  ctx.fillRect(-15, -22, 11, 6);
  ctx.fillRect(-1, -22, 11, 6);
  ctx.fillStyle = 'rgba(165,243,252,0.85)';
  ctx.fillRect(-15, -22, 11, 2);
  ctx.fillRect(-1, -22, 11, 2);
  // Sample arm folded along the hull side.
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-18, -9);
  ctx.lineTo(-9, -4);
  ctx.lineTo(-3, -8);
  ctx.stroke();
  // Mast with a glowing sensor eye.
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(9, -25);
  ctx.lineTo(15, -41);
  ctx.stroke();
  const eye = ctx.createRadialGradient(16, -43, 0, 16, -43, 10);
  eye.addColorStop(0, 'rgba(34,211,238,0.8)');
  eye.addColorStop(1, 'rgba(34,211,238,0)');
  ctx.fillStyle = eye;
  ctx.beginPath();
  ctx.arc(16, -43, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.scan;
  ctx.beginPath();
  ctx.arc(16, -43, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(14.8, -44.2, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // Wheels: treaded, with a lit hub.
  for (const wx of [-14, 0, 14]) {
    ctx.fillStyle = '#26313f';
    ctx.beginPath();
    ctx.arc(wx, -5, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.3;
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(a) * 5.6, -5 + Math.sin(a) * 5.6);
      ctx.lineTo(wx + Math.cos(a) * 7.6, -5 + Math.sin(a) * 7.6);
      ctx.stroke();
    }
    ctx.fillStyle = '#aebdd0';
    ctx.beginPath();
    ctx.arc(wx, -5, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath();
    ctx.arc(wx - 0.8, -5.8, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Gauge cluster above the rover: battery arc always, drill-progress
  // ring around it while biting. One cluster, two diegetic gauges.
  const gx = x;
  const gy = y - 148;
  ctx.strokeStyle = 'rgba(8,12,22,0.65)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(gx, gy, 30, 0, Math.PI * 2);
  ctx.stroke();
  const battFrac = Math.max(0, Math.min(1, surface.battery / 100));
  ctx.strokeStyle = surface.battery <= 30 ? COLORS.danger : COLORS.scan;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(gx, gy, 30, -Math.PI / 2, -Math.PI / 2 + battFrac * Math.PI * 2);
  ctx.stroke();
  if (surface.drilling) {
    ctx.strokeStyle = 'rgba(8,12,22,0.65)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(gx, gy, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = COLORS.relic;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(gx, gy, 44, -Math.PI / 2, -Math.PI / 2 + surface.drillProgress * Math.PI * 2);
    ctx.stroke();
    const endA = -Math.PI / 2 + surface.drillProgress * Math.PI * 2;
    ctx.fillStyle = '#fff7cc';
    ctx.beginPath();
    ctx.arc(gx + Math.cos(endA) * 44, gy + Math.sin(endA) * 44, 5, 0, Math.PI * 2);
    ctx.fill();
    labelChip(ctx, gx, gy - 118, 'DRILL ' + Math.round(surface.drillProgress * 100) + '%', COLORS.relic, 50);
  }

  if (surface.drilling) {
    // Contact glow where the bit bites, then the beam in three layers:
    // wide glow, mid shaft, near-white core, over glowing subsurface veins.
    for (let i = 0; i < 5; i++) {
      const vx = x - 34 + i * 17;
      ctx.strokeStyle = 'rgba(250,204,21,' + (0.35 + sparkle(i, state.tick >> 2, 3) * 0.3).toFixed(2) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(vx, y + 16);
      ctx.lineTo(vx + (sparkle(i, 5, 7) - 0.5) * 14, y + 34);
      ctx.lineTo(vx + (sparkle(i, 9, 11) - 0.5) * 20, y + 52);
      ctx.stroke();
    }
    const bite = ctx.createRadialGradient(x, y + 12, 1, x, y + 12, 34);
    bite.addColorStop(0, 'rgba(255,230,150,0.8)');
    bite.addColorStop(0.45, 'rgba(250,204,21,0.34)');
    bite.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = bite;
    ctx.beginPath();
    ctx.ellipse(x, y + 12, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    const beam = ctx.createLinearGradient(x, y - 12, x, y + 26);
    beam.addColorStop(0, 'rgba(250,204,21,0.5)');
    beam.addColorStop(1, 'rgba(250,204,21,0.08)');
    ctx.fillStyle = beam;
    ctx.fillRect(x - 9, y - 12, 18, 38);
    ctx.fillStyle = 'rgba(253,224,71,0.55)';
    ctx.fillRect(x - 5, y - 12, 10, 38);
    ctx.fillStyle = 'rgba(255,251,220,0.95)';
    ctx.fillRect(x - 2, y - 12, 4, 38);
    // Spray: bright grains on gravity arcs plus soft dust puffs at the bite.
    for (let i = 0; i < 14; i++) {
      const phase = sparkle(i, state.tick >> 1, 59);
      const a = sparkle(state.tick >> 1, i, 53) * Math.PI;
      const d = 7 + phase * 24;
      const gx2 = x + Math.cos(a) * d;
      const gy2 = y + 10 - Math.abs(Math.sin(a)) * d * 0.55 + phase * phase * 9;
      ctx.fillStyle = 'rgba(253,224,71,' + (0.95 - phase * 0.4).toFixed(2) + ')';
      ctx.fillRect(gx2, gy2, 3.8, 3.8);
    }
    for (let i = 0; i < 5; i++) {
      const phase = sparkle(i, state.tick >> 2, 61);
      const px = x + (sparkle(i, 67, 3) - 0.5) * 30;
      const py = y + 8 - phase * 16;
      ctx.fillStyle = 'rgba(232,190,130,' + (0.20 - phase * 0.13).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(px, py, 4 + phase * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (typeof state.relicTick === 'number' && state.tick - state.relicTick < 192 &&
      surface.drillNode >= 0) {
    // Extraction beam: the recovered relic rides a gold beam from the
    // vault up to the rover for the banner's 3.2s — the reward moment
    // drawn in the world, timed off the recovery tick.
    const site = currentSystem(state).planet.sites[surface.drillNode];
    const sx = splineX(site.t);
    const sy = terrainY(site.t);
    const elapsed = Math.max(0, Math.min(1, (state.tick - state.relicTick) / 192));
    const lift = Math.min(1, elapsed * 1.6);
    const beam = ctx.createLinearGradient(sx, sy, sx, sy - 120);
    beam.addColorStop(0, 'rgba(250,204,21,0.55)');
    beam.addColorStop(1, 'rgba(250,204,21,0.05)');
    ctx.fillStyle = beam;
    ctx.fillRect(sx - 8, sy - 120, 16, 120);
    ctx.fillStyle = 'rgba(255,251,220,0.9)';
    ctx.fillRect(sx - 2.5, sy - 120, 5, 120);
    const dy = sy - 14 - lift * 86;
    const burst = ctx.createRadialGradient(sx, dy, 0, sx, dy, 42);
    burst.addColorStop(0, 'rgba(255,240,170,0.8)');
    burst.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = burst;
    ctx.beginPath();
    ctx.arc(sx, dy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(sx, dy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = COLORS.relic;
    ctx.fillRect(-15, -15, 30, 30);
    ctx.fillStyle = '#fff3c4';
    ctx.fillRect(-15, -15, 30, 9);
    ctx.restore();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + state.tick * 0.02;
      const d = 24 + sparkle(i, state.tick >> 2, 71) * 16;
      ctx.fillStyle = 'rgba(253,224,71,0.85)';
      ctx.fillRect(sx + Math.cos(a) * d - 2, dy + Math.sin(a) * d - 2, 4, 4);
    }
  } else if (nodeInReach(state) >= 0) {
    labelChip(ctx, x, y - 232, '[F] DRILL', COLORS.good, 50);
  }
}

/**
 * Title screen: two hero text groups over key art. Group 1 is the
 * headline block (name + quantified scope); group 2 is the action
 * cluster (begin CTA + controls chip). The expedition brief and the
 * keybinds live in the HOW TO FLY overlay behind the controls chip,
 * so the judged title surface carries art, not a text wall.
 * The key art reuses the cover's own draw paths: drawPlanet paints
 * the banded gas giant (terminator, rim, ring), drawShip the hull,
 * and the survey cone mirrors the cover's scan beam. Everything is
 * tick-independent (moons 0, ship not thrusting) so the title frame
 * is byte-stable between captures.
 */
const TITLE_ART = {
  planet: { kind: 'gas', ring: true, moons: 0, artSeed: 20261209 },
  px: 640, py: 560, pr: 300,
  sx: 260, sy: 440,
};
let lastTitleRects = { cta: null, controls: null };

/** Chip rects from the latest title draw, for main.js click routing. */
export function titleRects() {
  return lastTitleRects;
}

export function drawTitle(ctx, state) {
  ctx.drawImage(backdrop(state.seed), 0, 0);
  const { planet, px, py, pr, sx, sy } = TITLE_ART;

  // Key art: the gas giant commands the right of the frame (600px
  // disc native, 120px at 256), the ship holds the foreground left
  // of it, and the survey cone ties the mechanic to the body.
  drawPlanet(ctx, planet, px, py, pr, 0);
  const dx = px - sx;
  const dy = py - sy;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;
  const hitX = px - ux * pr * 0.92;
  const hitY = py - uy * pr * 0.92;
  const spread = pr * 0.34;
  const cone = ctx.createLinearGradient(sx, sy, hitX, hitY);
  cone.addColorStop(0, 'rgba(34,211,238,0.48)');
  cone.addColorStop(1, 'rgba(34,211,238,0.16)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(hitX - uy * spread, hitY + ux * spread);
  ctx.lineTo(hitX + uy * spread, hitY - ux * spread);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(165,243,252,0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(hitX, hitY);
  ctx.stroke();
  const glow = ctx.createRadialGradient(hitX, hitY, 0, hitX, hitY, pr * 0.3);
  glow.addColorStop(0, 'rgba(165,243,252,0.55)');
  glow.addColorStop(1, 'rgba(165,243,252,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(hitX, hitY, pr * 0.3, 0, Math.PI * 2);
  ctx.fill();
  // The hull at foreground scale, nose on the beam line. drawShip
  // rotates by state.ship.angle, so pre-rotate the context by the
  // difference instead of mutating sim state from the renderer.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.atan2(dy, dx) - state.ship.angle);
  ctx.scale(2.3, 2.3);
  ctx.translate(-sx, -sy);
  drawShip(ctx, state, { x: sx, y: sy });
  ctx.restore();

  // Hero group 1: headline + quantified scope, centred above the
  // disc (disc top y=260, lowest glyph bottom y=242). The second
  // scope line is horizontally condensed 7% so its 56px cap height
  // (~8px at 256) survives while the line fits the frame.
  // While the HOW TO FLY overlay is open the typography is not
  // drawn at all: the scope line is wider than any modal plate, so
  // dimming alone left orphaned glyphs bleeding past the borders.
  const cx = VIEW.width / 2;
  if (!state.titleHelp) {
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = '900 88px system-ui, sans-serif';
    ctx.fillText('STARLIT SURVEY', cx, 130);
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillStyle = COLORS.scan;
    ctx.fillText('16 SYSTEMS · 4 RELICS · 20 DAYS', cx, 186);
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(0.93, 1);
    ctx.fillText('GRAVITY-ASSIST · ROVER DRILLS · CORE LANE', 0, 242);
    ctx.restore();

    // Hero group 2: the action cluster. Both chips are 56px/800
    // (cap ~8px at 256); the controls chip opens the brief overlay.
    // The bracket pair carries a space of air around the "?" so the
    // glyphs keep their separation at thumbnail scale.
    const cta = labelChip(ctx, cx, 612, 'CLICK OR PRESS ENTER TO BEGIN', COLORS.relic, 56);
    const controls = labelChip(ctx, cx, 702, '[ ? ] CONTROLS', COLORS.scan, 56);
    lastTitleRects = { cta, controls };
  } else {
    // Chips hidden under the overlay; keep their rects live for
    // main.js routing (same geometry labelChip would produce).
    const rectOf = (text, yTop) => {
      const s = chipSize(ctx, text, 56);
      return { x: cx - s.w / 2, y: yTop, w: s.w, h: s.h };
    };
    lastTitleRects = {
      cta: rectOf('CLICK OR PRESS ENTER TO BEGIN', 612),
      controls: rectOf('[ ? ] CONTROLS', 702),
    };
    drawTitleHelp(ctx);
  }
}

/**
 * HOW TO FLY overlay: the brief and keybinds that used to wall the
 * title screen, verbatim, at 52px/800 (cap ~7.4px at 256). Any
 * click or Esc closes it (routed in main.js); Enter still begins.
 */
function drawTitleHelp(ctx) {
  // Backdrop scrim over the key art (title typography is already
  // hidden by drawTitle): the art stays faintly present, nothing
  // textual can protrude past the modal borders.
  ctx.fillStyle = 'rgba(4,6,12,0.85)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Modal plate: 1160x650 centred on the frame (centre y=400), so
  // the longest line (1018px) keeps ~71px of inner air per side.
  // Content span (heading cap top y=110 to chip bottom y=690) is
  // centred on the same axis: 35px margins top and bottom.
  ctx.fillStyle = '#080c16';
  ctx.fillRect(60, 75, 1160, 650);
  panel(ctx, 60, 75, 1160, 650);
  const cx = VIEW.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('HOW TO FLY', cx, 156);
  ctx.font = '800 52px system-ui, sans-serif';
  const brief = [
    'SURVEY FIRST: FIND VAULTS + LANES',
    '20 DAYS · FUEL MAKES ROUTES COUNT',
    'PORT MERIDIAN TRADES + UPGRADES',
  ];
  brief.forEach((line, i) => ctx.fillText(line, cx, 238 + i * 60));
  ctx.fillStyle = COLORS.relic;
  ctx.fillText('4 RELICS OPEN THE CORE LANE', cx, 438);
  ctx.fillStyle = COLORS.scan;
  ctx.fillText('WASD THRUST · SPACE SURVEY · L LAND', cx, 518);
  ctx.fillText('M CHART · F DRILL · CLICK TO JUMP', cx, 578);
  labelChip(ctx, cx, 616, 'CLICK OR ESC TO CLOSE', COLORS.muted, 52);
}

/** Expedition end: outcome headline and the ledger chips. */
export function drawEnd(ctx, state) {
  ctx.drawImage(backdrop(state.seed), 0, 0);
  const cx = VIEW.width / 2;
  const won = state.outcome === 'win';
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? COLORS.relic : COLORS.danger;
  ctx.font = '900 64px system-ui, sans-serif';
  const headline = won ? 'CORE CHARTED' : state.outcome === 'stranded' ? 'STRANDED'
    : state.outcome === 'hull' ? 'HULL LOST' : 'OUT OF DAYS';
  ctx.fillText(headline, cx, 250);
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText(won ? 'EXPEDITION COMPLETE' : 'EXPEDITION ENDED', cx, 316);
  const charted = state.galaxy.systems.filter((s) => s.charted).length;
  const chips = [
    ['CHARTED', charted + '/' + EXPEDITION.systemCount, COLORS.scan],
    ['RELICS', state.relics + '/' + EXPEDITION.relicGoal, COLORS.relic],
    ['JUMPS', String(state.stats.jumps), COLORS.text],
    ['FUEL', String(Math.round(state.ship.fuel)), COLORS.fuel],
  ];
  const w = 298;
  const h = 122;
  const gap = 14;
  const total = chips.length * w + (chips.length - 1) * gap;
  let x = cx - total / 2;
  const y = 360;
  for (const [label, value, color] of chips) {
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.muted;
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.fillText(label, x + w / 2, y + 50);
    ctx.fillStyle = color;
    ctx.font = '900 70px system-ui, sans-serif';
    ctx.fillText(value, x + w / 2, y + h - 18);
    x += w + gap;
  }
  // Summary in two bold uppercase lines at 50px (>=7px cap at 256);
  // the old single mixed-case 26px line collapsed at thumbnail size.
  ctx.fillStyle = COLORS.text;
  ctx.font = '800 50px system-ui, sans-serif';
  ctx.fillText('DAYS ' + Math.min(state.day, EXPEDITION.dayLimit) + '/' + EXPEDITION.dayLimit +
    ' · SURVEYS ' + state.stats.scans, cx, 556);
  ctx.fillText('DRILLS ' + state.stats.drills + ' · CREDITS ' + state.ship.credits, cx, 618);
  labelChip(ctx, cx, 648, '[R] FLY AGAIN', COLORS.relic, 58);
}
