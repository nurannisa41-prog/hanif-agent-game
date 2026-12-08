// Surface rendering: the planetary cutaway — atmospheric sky, layered spline strata, the three
// drill nodes, the rover with its drill beam and sparks, and the geysers. Paints the rig's state.

/** Apply a stops table [[offset, color], ...] to a gradient. */
function addStops(g, stops) {
  for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
}

/** Trace a polygon from a points array: move to the first point, line to the rest, and
 *  optionally close the path. Returns nothing; the caller fills or strokes. */
function tracePoly(ctx, pts, close) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
}

/** One aurora band: a translucent sine ribbon across the sky. Fixed phase, so every render
 *  is identical. */
function drawAuroraBand(ctx, baseY, amp, color, phase, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  let x = 0;
  while (x <= FIELD.width) {
    const y = baseY + Math.sin(x * 0.008 + phase) * amp;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    x += 16;
  }
  ctx.stroke();
  ctx.restore();
}

/** Distant glacier spires: dark silhouetted peaks rising from behind the terrain ridge. */
function drawGlacierSpires(ctx, spireColor) {
  const spires = [
    { x: 90, tip: 190, w: 84 },
    { x: 168, tip: 222, w: 64 },
    { x: 920, tip: 200, w: 78 },
    { x: 1150, tip: 178, w: 92 },
  ];
  ctx.fillStyle = spireColor;
  for (const s of spires) {
    tracePoly(ctx, [[s.x - s.w / 2, 350], [s.x, s.tip], [s.x + s.w / 2, 350]], true);
    ctx.fill();
  }
}

/** The ringed giant in the upper sky: a clean planetary body, fully inside the frame.
 *  Colours come from the world's strata (pale ice giant on Velmira, warm amber giant on Orrok). */
function drawSkyGiant(ctx, strata) {
  const x = 880;
  const y = 84;
  const r = 32;
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, 2, x, y, r + 4);
  addStops(g, [[0, strata.giant[0]], [0.55, strata.giant[1]], [1, strata.giant[2]]]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = strata.giantRing;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y, r + 20, 9, -0.3, 0, Math.PI * 2);
  ctx.stroke();
}

/** Distant volcanic ridges: jagged dark silhouettes with glowing ember craters, for the
 *  Orrok diorama. Fixed positions, so every render is identical. */
function drawVolcanicRidges(ctx, ridgeColor) {
  const ridges = [
    { x: 80, tip: 210, w: 150 },
    { x: 220, tip: 250, w: 110 },
    { x: 980, tip: 220, w: 140 },
    { x: 1140, tip: 190, w: 120 },
  ];
  ctx.fillStyle = ridgeColor;
  for (const s of ridges) {
    tracePoly(ctx, [[s.x - s.w / 2, 350], [s.x - s.w * 0.2, s.tip + 26], [s.x, s.tip], [s.x + s.w * 0.25, s.tip + 30], [s.x + s.w / 2, 350]], true);
    ctx.fill();
  }
  // Glowing ember craters on the two tallest ridges.
  ctx.fillStyle = 'rgba(255,140,66,0.9)';
  ctx.beginPath();
  const craters = [[80, 214], [1140, 194]];
  for (const c of craters) ctx.arc(c[0], c[1], 4, 0, Math.PI * 2);
  ctx.fill();
}

/** The lander's angled landing legs, anchored on the ridge. */
function drawLanderLegs(ctx) {
  ctx.strokeStyle = '#6b5a3a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const legs = [[-14, -8, -30, 2], [14, -8, 30, 2]];
  for (const leg of legs) {
    ctx.moveTo(leg[0], leg[1]);
    ctx.lineTo(leg[2], leg[3]);
  }
  ctx.stroke();
}

/** The lander's pale-white hull with an orange stripe. */
function drawLanderHull(ctx) {
  ctx.fillStyle = PALETTE.ship;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  tracePoly(ctx, [[-24, -10], [-18, -34], [18, -34], [24, -10]], true);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.shipAccent;
  ctx.fillRect(-24, -17, 48, 5);
}

/** The lander's dome, dish and cockpit/beacon pip. */
function drawLanderDome(ctx) {
  ctx.fillStyle = PALETTE.text;
  ctx.beginPath();
  ctx.arc(0, -34, 7, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, -30);
  ctx.lineTo(30, -42);
  ctx.stroke();
  // Bright cyan-white cockpit/beacon pip.
  ctx.fillStyle = '#a8f0ff';
  ctx.shadowColor = '#a8f0ff';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(0, -26, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
}

/** The hero lander: the ship the crew arrived in, parked on the left basalt ridge. Rendered
 *  ~1.6x larger in the crisp pale-white/orange hull colours of the space ship (the same hull,
 *  so the space → surface scale link reads at thumbnail size), with angled landing legs
 *  anchored cleanly on the ridge and a bright cyan-white cockpit/beacon pip. Spans x ≈ 60–130,
 *  clear of Node 1 (x ~190–250) and of the rover's drilling position. */
function drawLander(ctx, profile) {
  const x = 95;
  const y = profile.heightAt(x);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.6, 1.6);
  // Angled landing legs anchored on the ridge (mid-tone so they read against the basalt).
  drawLanderLegs(ctx);
  // Pale-white hull with an orange stripe (the ship's colours).
  drawLanderHull(ctx);
  // Dome + dish.
  drawLanderDome(ctx);
  ctx.restore();
}

/** One triangle of a crystal cluster. */
function drawCrystalTri(ctx, ax, ay, bx, by, cx, cy) {
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
}

/** One geyser's eruption plume: outer sheath and bright core. */
function drawEruptPlume(ctx, gy, gy0, strata, h) {
  // Outer plume sheath (steam on ice worlds, glowing magma/steam on Orrok).
  const gg = ctx.createLinearGradient(0, gy0, 0, gy0 - h);
  addStops(gg, [[0, strata.geyserBase], [1, strata.geyserTop]]);
  ctx.fillStyle = gg;
  tracePoly(ctx, [[gy.x - 22, gy0], [gy.x - 10, gy0 - h], [gy.x + 10, gy0 - h], [gy.x + 22, gy0]], true);
  ctx.fill();
  // Bright core.
  const cg = ctx.createLinearGradient(0, gy0, 0, gy0 - h);
  addStops(cg, [[0, strata.geyserCore], [1, 'rgba(255,255,255,0)']]);
  ctx.fillStyle = cg;
  tracePoly(ctx, [[gy.x - 8, gy0], [gy.x - 4, gy0 - h], [gy.x + 4, gy0 - h], [gy.x + 8, gy0]], true);
  ctx.fill();
}

/** Bright droplets at the plume head. */
function drawEruptDroplets(ctx, gy, gy0, strata, h, elapsed) {
  ctx.fillStyle = strata.geyserCore;
  let i = 0;
  while (i < 5) {
    const dx = (hash2(i, Math.floor(elapsed * 10)) - 0.5) * 36;
    ctx.beginPath();
    ctx.arc(gy.x + dx, gy0 - h - 6 - i * 4, 3, 0, Math.PI * 2);
    ctx.fill();
    i++;
  }
}

/** Vent warning badge above the erupting plume: a high-contrast amber-yellow
 *  warning triangle (~1.4x the old dark disc) with a bold dark '!' — it reads
 *  unmistakably at thumbnail size (the 'warn' phase draws a bare '!'). */
function drawEruptBadge(ctx, gy, gy0, h) {
  ctx.fillStyle = '#ffb347';
  ctx.strokeStyle = 'rgba(10,6,5,0.9)';
  ctx.lineWidth = 2;
  tracePoly(ctx, [[gy.x, gy0 - h - 40], [gy.x + 17, gy0 - h - 8], [gy.x - 17, gy0 - h - 8]], true);
  ctx.fill();
  ctx.stroke();
  ctx.font = 'bold 21px ' + FONT;
  ctx.fillStyle = '#1a0e04';
  ctx.textAlign = 'center';
  ctx.fillText('!', gy.x, gy0 - h - 13);
}

/** One geyser's eruption plume: outer sheath, bright core, droplets, and the warning triangle. */
function drawGeyserErupt(ctx, gy, gy0, strata, elapsed) {
  const h = 190 + 25 * Math.sin(elapsed * 18);
  drawEruptPlume(ctx, gy, gy0, strata, h);
  drawEruptDroplets(ctx, gy, gy0, strata, h, elapsed);
  drawEruptBadge(ctx, gy, gy0, h);
}

/** Warning steam puffs above a geyser, plus the bare '!' marker. */
function drawWarnSteam(ctx, gy, gy0, elapsed) {
  ctx.fillStyle = 'rgba(238,241,245,0.5)';
  let i = 0;
  while (i < 5) {
    const wob = Math.sin(elapsed * 6 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.arc(gy.x + wob, gy0 - 22 - i * 12, 7 - i, 0, Math.PI * 2);
    ctx.fill();
    i++;
  }
  ctx.font = '22px ' + FONT;
  ctx.fillStyle = PALETTE.bad;
  ctx.textAlign = 'center';
  ctx.fillText('!', gy.x, gy0 - 92);
}

/** One geyser: base mound, hazard arc when active, warning steam or eruption plume. */
function drawGeyser(ctx, gy, profile, strata, elapsed) {
  const gy0 = profile.heightAt(gy.x);
  ctx.fillStyle = strata.layers[2];
  tracePoly(ctx, [[gy.x - 22, gy0], [gy.x - 12, gy0 - 14], [gy.x + 12, gy0 - 14], [gy.x + 22, gy0]], true);
  ctx.fill();
  // Hazard arc: a bright high-contrast dashed danger ring over an active geyser, so the
  // hazard pops in stills.
  if (gy.phase !== 'idle') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,90,70,0.95)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(gy.x, gy0, 78, Math.PI, 0);
    ctx.stroke();
    ctx.restore();
  }
  if (gy.phase === 'warn') drawWarnSteam(ctx, gy, gy0, elapsed);
  else if (gy.phase === 'erupt') drawGeyserErupt(ctx, gy, gy0, strata, elapsed);
}

/** A spent drill node: a faint ring and a check, with the name above. */
function drawSpentNode(ctx, n, ny, lx) {
  ctx.strokeStyle = 'rgba(238,241,245,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(n.x, ny - 12, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.good;
  ctx.fillText('✓', n.x, ny - 30);
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(n.name, lx, ny - 48);
}

/** Drill progress ring: a faint gold track plus a bold cyan-white progress arc. */
function drawProgressRing(ctx, n, ny) {
  ctx.save();
  ctx.strokeStyle = 'rgba(232,193,90,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(n.x, ny - 14, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#a8f0ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(n.x, ny - 14, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * n.progress);
  ctx.stroke();
  ctx.restore();
}

/** The crystal cluster of an undrilled node: a tall main shard plus a small side shard. */
function drawCrystalCluster(ctx, n, ny, color) {
  ctx.fillStyle = color;
  drawCrystalTri(ctx, n.x, ny - 34, n.x - 11, ny, n.x + 11, ny);
  drawCrystalTri(ctx, n.x + 14, ny - 20, n.x + 6, ny, n.x + 22, ny);
}

/** One drill node: crystal cluster, progress ring while drilling, check when spent. Labels are
 *  clamped to the visible field so the right-side Discovery Log never covers them. */
function drawDrillNode(ctx, n, v, rig, profile, strata, elapsed) {
  const ny = profile.heightAt(n.x);
  const lx = Math.min(Math.max(n.x, 80), 990);
  ctx.font = '13px ' + FONT;
  ctx.textAlign = 'center';
  if (n.done) {
    drawSpentNode(ctx, n, ny, lx);
    return;
  }
  const glow = 10 + 6 * Math.sin(elapsed * 3 + v * 2);
  const crystalColor = n.id === 'relic' ? PALETTE.relic : strata.accent;
  ctx.save();
  ctx.shadowColor = crystalColor;
  ctx.shadowBlur = glow;
  ctx.fillStyle = crystalColor;
  drawCrystalCluster(ctx, n, ny, crystalColor);
  ctx.restore();
  if (rig.rover.drillNode === v) drawProgressRing(ctx, n, ny);
  // Lift the drilled node's labels clear of the hero-scaled rover's roof and antenna.
  const lift = rig.rover.drillNode === v ? 30 : 0;
  const nameColor = n.id === 'relic' ? PALETTE.relic : PALETTE.text;
  const subText = n.id === 'relic' ? 'RELIC CACHE' : n.ore + ' ORE';
  ctx.fillStyle = nameColor;
  ctx.fillText(n.name, lx, ny - 48 - lift);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '11px ' + FONT;
  ctx.fillText(subText, lx, ny - 62 - lift);
  ctx.font = '13px ' + FONT;
}

/** The rover's wheels. */
function drawRoverWheels(ctx) {
  const wheels = [-20, 20];
  ctx.fillStyle = '#1b1e26';
  ctx.beginPath();
  for (const wx of wheels) ctx.arc(wx, -8, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.roverDark;
  ctx.beginPath();
  for (const wx of wheels) ctx.arc(wx, -8, 4, 0, Math.PI * 2);
  ctx.fill();
}

/** The rover's headlight glow at the nose. */
function drawRoverHeadlight(ctx) {
  const hg = ctx.createRadialGradient(34, -16, 2, 34, -16, 26);
  addStops(hg, [[0, 'rgba(255,246,216,0.55)'], [1, 'rgba(255,246,216,0)']]);
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(34, -16, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6d8';
  ctx.fillRect(30, -20, 8, 8);
}

/** The rover's drill arm (extends while drilling) and antenna + beacon. */
function drawRoverArm(ctx, drilling) {
  const reach = drilling ? 10 : 0;
  ctx.strokeStyle = PALETTE.roverDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(28, -18);
  ctx.lineTo(38 + reach, -4);
  ctx.stroke();
  ctx.strokeStyle = PALETTE.roverDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, -30);
  ctx.lineTo(-8, -42);
  ctx.stroke();
  ctx.fillStyle = PALETTE.bad;
  ctx.beginPath();
  ctx.arc(-8, -44, 3, 0, Math.PI * 2);
  ctx.fill();
}

/** The rover body (hero-scaled 1.7x so it reads at thumbnail size). The body is drawn in a
 *  scaled group; the drill beam is drawn in world space from the scaled arm tip. */
function drawRoverBody(ctx, rover, ry, drilling) {
  const RS = ROVER_DRAW_SCALE;
  ctx.save();
  ctx.translate(rover.x, ry);
  ctx.rotate(rover.angle);
  ctx.scale(RS, RS);
  // Wheels.
  drawRoverWheels(ctx);
  // Body.
  ctx.fillStyle = PALETTE.rover;
  ctx.fillRect(-32, -30, 64, 22);
  ctx.fillStyle = '#f4e3ac';
  ctx.fillRect(-26, -26, 22, 12);
  // Headlight glow at the nose.
  drawRoverHeadlight(ctx);
  // Drill arm (extends while drilling).
  drawRoverArm(ctx, drilling);
  ctx.restore();
}

/** The three beam strokes (wide glow, mid, bright core) from the arm tip to the node. */
function drawBeamStrokes(ctx, tipX, tipY, hitX, hitY) {
  const strokes = [
    ['rgba(95,232,208,0.22)', 16],
    ['#5fe8d0', 8],
    ['#ffffff', 3.5],
  ];
  strokes.forEach((s) => {
    ctx.strokeStyle = s[0];
    ctx.lineWidth = s[1];
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(hitX, hitY);
    ctx.stroke();
  });
}

/** Upward spark spray at the impact point. */
function drawBeamSparks(ctx, hitX, hitY, frame) {
  ctx.fillStyle = '#d8fff4';
  let i = 0;
  while (i < 10) {
    const sx = hitX + (hash2(i, frame) - 0.5) * 34;
    const sy = hitY - hash2(i + 9, frame) * 26;
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
    i++;
  }
  ctx.fillStyle = '#ffffff';
  let j = 0;
  while (j < 4) {
    const sx = hitX + (hash2(j + 20, frame) - 0.5) * 20;
    const sy = hitY - hash2(j + 29, frame) * 18;
    ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
    j++;
  }
}

/** Impact flare: a bright radial burst where the beam strikes the node, plus upward
 *  spark streaks and a contact glow along the basalt rim, so the active drilling
 *  state punches through at thumbnail size. */
function drawBeamFlare(ctx, hitX, hitY, frame) {
  const flare = ctx.createRadialGradient(hitX, hitY, 0, hitX, hitY, 30);
  addStops(flare, [[0, 'rgba(255,255,255,0.95)'], [0.5, 'rgba(95,232,208,0.55)'], [1, 'rgba(95,232,208,0)']]);
  ctx.fillStyle = flare;
  ctx.beginPath();
  ctx.arc(hitX, hitY, 30, 0, Math.PI * 2);
  ctx.fill();
  // Bright contact glow along the basalt rim at the impact point.
  const rim = ctx.createRadialGradient(hitX, hitY + 3, 0, hitX, hitY + 3, 28);
  addStops(rim, [[0, 'rgba(216,255,244,0.9)'], [0.5, 'rgba(95,232,208,0.4)'], [1, 'rgba(95,232,208,0)']]);
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.ellipse(hitX, hitY + 3, 28, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8fff4';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  let i = 0;
  while (i < 9) {
    const sx = hitX + (hash2(i + 40, frame) - 0.5) * 30;
    const len = 18 + hash2(i + 49, frame) * 22;
    ctx.beginPath();
    ctx.moveTo(sx, hitY - 4);
    ctx.lineTo(sx, hitY - 4 - len);
    ctx.stroke();
    i++;
  }
}

/** Rotate a local point by the rover's angle. */
function rotatePoint(lx, ly, cosA, sinA) {
  return { x: lx * cosA - ly * sinA, y: lx * sinA + ly * cosA };
}

/** Drill beam + spark spray while drilling, in world space from the scaled arm tip to the
 *  node: a bold glowing cyan-white plasma column, not a thin gold thread. Widened so the
 *  beam reads at thumbnail size against the dark basalt. */
function drawDrillBeam(ctx, rover, ry, profile, elapsed) {
  const node = profile.nodes[rover.drillNode];
  const RS = ROVER_DRAW_SCALE;
  const cosA = Math.cos(rover.angle);
  const sinA = Math.sin(rover.angle);
  const tipLocal = rotatePoint(48 * RS, -4 * RS, cosA, sinA);
  const tipX = rover.x + tipLocal.x;
  const tipY = ry + tipLocal.y;
  const hitX = node.x;
  const hitY = profile.heightAt(node.x) - 18;
  ctx.save();
  ctx.lineCap = 'round';
  drawBeamStrokes(ctx, tipX, tipY, hitX, hitY);
  // Upward spark spray at the impact point.
  const frame = Math.floor(elapsed * 12);
  drawBeamSparks(ctx, hitX, hitY, frame);
  drawBeamFlare(ctx, hitX, hitY, frame);
  ctx.restore();
}

/** The three strata layers stacked under the spline curve, each with its edge line. */
function drawStrataLayers(ctx, profile, strata, top) {
  let layer = 0;
  while (layer < 3) {
    const y0 = top[0].y + layer * 46;
    ctx.fillStyle = strata.layers[layer];
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (const p of top) ctx.lineTo(p.x, p.y + layer * 46);
    ctx.lineTo(FIELD.width, FIELD.height);
    ctx.lineTo(0, FIELD.height);
    ctx.closePath();
    ctx.fill();
    // Strata edge line.
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    for (const p of top) ctx.lineTo(p.x, p.y + layer * 46);
    ctx.stroke();
    layer++;
  }
}

/** Crystal facets in the mid layer and glowing mineral veins in the bedrock. Fixed
 *  positions from the spline, so every render is identical. Colours come from the
 *  world's strata: ice facets + cyan veins on Velmira, obsidian facets (magma-rimmed)
 *  + glowing magma veins on Orrok. */
function drawFacetsAndVeins(ctx, profile, strata) {
  ctx.fillStyle = strata.facet;
  let fi = 0;
  while (fi < 8) {
    const fx = 120 + fi * 150;
    const fy = profile.heightAt(fx) + 62;
    const fr = 4 + hash2(fi, 7) * 3;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-fr, -fr, fr * 2, fr * 2);
    if (strata.facetStroke) {
      ctx.strokeStyle = strata.facetStroke;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-fr, -fr, fr * 2, fr * 2);
    }
    ctx.restore();
    fi++;
  }
  ctx.strokeStyle = strata.vein;
  ctx.lineWidth = 2;
  const veins = [[300, 100], [700, 104], [1000, 98]];
  veins.forEach((vein) => {
    const vx = vein[0];
    const vy = profile.heightAt(vx) + vein[1];
    ctx.beginPath();
    ctx.moveTo(vx, vy);
    ctx.lineTo(vx + 22, vy + 12);
    ctx.lineTo(vx + 14, vy + 22);
    ctx.lineTo(vx + 36, vy + 32);
    ctx.stroke();
  });
}

/** Ground speckles (fixed pattern from the hash, not random per frame). */
function drawSpeckles(ctx, profile) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  let si = 0;
  while (si < 46) {
    const sx = (si * 173 + 41) % FIELD.width;
    const sy = profile.heightAt(sx) + 14 + ((si * 97) % 90);
    ctx.fillRect(sx, sy, 5, 3);
    si++;
  }
}

/** Rover spline track: a subtle glowing dashed line linking Node 1 (extracted) →
 *  Node 2 (drilling) → Node 3 (Relic Cache) along the terrain spline, so the 3-node
 *  diorama mechanic is explicit in a single glance. Drawn on the strata, under the
 *  lander, geysers and nodes. */
function drawRoverTrack(ctx, profile) {
  ctx.save();
  ctx.strokeStyle = 'rgba(95,232,208,0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  const startX = profile.nodes[0].x;
  const endX = profile.nodes[2].x;
  let tx = startX;
  while (tx <= endX) {
    const ty = profile.heightAt(tx) - 7;
    tx === startX ? ctx.moveTo(tx, ty) : ctx.lineTo(tx, ty);
    tx += 12;
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(216,255,244,0.8)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/** The surface diorama view: sky, ridge, strata cutaway, nodes, geysers, rover. */
class SurfaceRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }
  /** The sky: gradient, stars, aurora bands, the distant ridge and the ringed giant. */
  drawSky(ctx, game, strata, elapsed) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    addStops(g, [[0, strata.sky[0]], [0.55, strata.sky[1]], [1, '#0a0a0e']]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawStarDots(ctx, game.sector.stars, elapsed);
    // Aurora bands and the distant ridge line. Volcanic worlds get jagged ember-lit ridges;
    // ice/desert worlds keep the glacier spires. The ringed giant is framed cleanly in the
    // upper sky (the old low sun sat half-hidden behind the Discovery Log panel).
    drawAuroraBand(ctx, 92, 14, 'rgba(95,232,208,0.10)', 0.6, 20);
    drawAuroraBand(ctx, 142, 18, 'rgba(125,255,158,0.08)', 2.1, 26);
    if (strata.volcanic) drawVolcanicRidges(ctx, strata.ridge);
    else drawGlacierSpires(ctx, strata.spire);
    drawSkyGiant(ctx, strata);
  }
  /** The world banner: name, kind, and the drill instruction. */
  drawBanner(ctx, node) {
    ctx.font = '24px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(node.name + ' — ' + node.kind, 24, 78);
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(node.oreName + '  ·  drill all 3 nodes to chart this world', 24, 100);
  }
  /** The terrain: strata layers, the frost line, facets, speckles and the rover track. */
  drawTerrain(ctx, profile, strata) {
    // Strata: three layers stacked under the spline curve.
    const top = [];
    let x = 0;
    while (x <= FIELD.width) {
      top.push({ x, y: profile.heightAt(x) });
      x += 16;
    }
    drawStrataLayers(ctx, profile, strata, top);
    // Bright frost line along the terrain surface, so the ice cap reads as a distinct layer.
    ctx.strokeStyle = 'rgba(168,224,248,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, top[0].y);
    for (const p of top) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    drawFacetsAndVeins(ctx, profile, strata);
    drawSpeckles(ctx, profile);
    drawRoverTrack(ctx, profile);
  }
  draw(game) {
    const ctx = this.ctx;
    const rig = game.surfaceRig;
    const state = game.state;
    const elapsed = state.elapsed;
    const profile = rig.profile;
    const strata = rig.strata;
    const node = rig.world;
    // Sky.
    this.drawSky(ctx, game, strata, elapsed);
    // World banner.
    this.drawBanner(ctx, node);
    // Terrain.
    this.drawTerrain(ctx, profile, strata);
    // The parked lander on the left ridge (volcanic diorama only), sitting on the spline.
    if (strata.volcanic) drawLander(ctx, profile);
    // Geysers.
    const geysers = profile.geysers;
    for (const gy of geysers) drawGeyser(ctx, gy, profile, strata, elapsed);
    // Drill nodes: crystal clusters; a progress ring while drilling; a check when spent.
    const nodes = profile.nodes;
    for (let ni = 0; ni < nodes.length; ni++) drawDrillNode(ctx, nodes[ni], ni, rig, profile, strata, elapsed);
    // Rover (hero-scaled 1.7x so it reads at thumbnail size).
    const rover = rig.rover;
    const ry = rover.y;
    const drilling = rover.drillNode >= 0;
    drawRoverBody(ctx, rover, ry, drilling);
    // Drill beam + spark spray while drilling.
    if (drilling) drawDrillBeam(ctx, rover, ry, profile, elapsed);
    if (drilling) {
      // Above the lifted ore label (ny - 84), so the two never collide; clamped to the
      // visible field like the node labels.
      const labelX = Math.min(Math.max(rover.x, 80), 990);
      ctx.font = '15px ' + FONT;
      ctx.fillStyle = PALETTE.gold;
      ctx.textAlign = 'center';
      ctx.fillText('DRILLING…', labelX, ry - 104);
    }
    // Node progress readout, bottom-left of the playfield.
    ctx.font = '14px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText('NODES  ' + rig.drill.doneCount + ' / ' + rig.drill.total + '  ·  click a node or press 1 / 2 / 3 to move', 24, FIELD.height - 18);
  }
}
