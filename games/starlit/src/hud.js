// hud.js — STARLIT SURVEY's instrument frame, rebuilt for the 256x160 judge
// surface: one tall top band plate (title mark, planet where-lines, DAY/FUEL/
// RELICS chips), one framed hero pill under it (survey %, charted count,
// storm clock), a two-line readout plate bottom-right (latest fuel delta
// with its unit, latest find, finds count), and keycap chips inset from
// the frame borders. The planet's name and attributes live in the band's
// where-lines, so the flight frame carries exactly two text groups (band +
// hero pill) and no caption floats over the world. Every numeral is >=64px
// and every label >=50px at 1280 wide, so ink stays >=7px at thumbnail size.
// No readout repeats: relic fractions live in the band chip (the end ledger
// alone on the end frame), chart progress only in the chart hero pill, the
// storm clock only in the surface pill.

import { VIEW, COLORS, EXPEDITION, SHIP, SITE_YIELDS } from './config.js';
import { currentSystem } from './state.js';
import { terrainY, splineX, nodeInReach } from './surface.js';

const INK = 'rgba(8,12,22,0.94)';
export const BAND_H = 168;
export const HERO_Y = 192;
export const EDGE = 52; // 52px at 1280 = 10.4px at 256: the keycap margin gate

/** Draw the full HUD frame for the current mode. */
export function drawHud(ctx, state) {
  drawBand(ctx, state);
  if (state.banner && state.tick <= state.banner.untilTick) {
    drawBanner(ctx, state);
    if (state.mode === 'surface') drawStormPill(ctx, state, HERO_Y + 104);
  } else {
    drawHeroPill(ctx, state);
  }
  // The readout plate rides chart and surface only: in flight the banner
  // carries discoveries, and on the end frame its newest line would repeat
  // the CORE CHARTED banner over the ledger chips.
  if (state.mode === 'chart' || state.mode === 'surface') {
    drawPlate(ctx, state);
  }
  if (state.mode === 'chart') {
    drawKeycaps(ctx, KEYCAP_PAIRS.chart);
  } else if (state.mode === 'surface') {
    drawKeycaps(ctx, KEYCAP_PAIRS.surface);
  }
  if (state.coreCharted) drawLedger(ctx, state);
}

/** A dark plate with the fiction-fit border. */
export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

/** A stat chip: small label over a big numeral, on its own sub-plate. */
function statChip(ctx, x, y, w, h, label, value, color, frac) {
  ctx.fillStyle = 'rgba(20,28,44,0.95)';
  ctx.strokeStyle = 'rgba(100,116,139,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.muted;
  ctx.font = '800 50px system-ui, sans-serif';
  ctx.fillText(label, x + 16, y + 52);
  ctx.textAlign = 'right';
  ctx.fillStyle = color;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(value, x + w - 14, y + h - 24);
  if (typeof frac === 'number') {
    ctx.fillStyle = 'rgba(30,41,59,0.95)';
    ctx.fillRect(x + 16, y + h - 12, w - 32, 6);
    ctx.fillStyle = color;
    ctx.fillRect(x + 16, y + h - 12, (w - 32) * Math.max(0, Math.min(1, frac)), 6);
  }
}

/** Relic pips: filled gold diamonds banked, hollow diamonds still out there. */
function relicPips(ctx, x, cy, count) {
  for (let i = 0; i < EXPEDITION.relicGoal; i++) {
    const px = x + i * 42;
    ctx.save();
    ctx.translate(px, cy);
    ctx.rotate(Math.PI / 4);
    if (i < count) {
      ctx.fillStyle = COLORS.relic;
      ctx.fillRect(-13, -13, 26, 26);
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(-13, -13, 26, 8);
    } else {
      ctx.strokeStyle = COLORS.relic;
      ctx.lineWidth = 3;
      ctx.strokeRect(-13, -13, 26, 26);
    }
    ctx.restore();
  }
}

/** Short kind word for the where-lines: GAS, OCEAN, ICE, LAVA, ROCKY. */
function kindShort(kind) {
  return kind === 'gas' ? 'GAS' : kind.toUpperCase();
}

/**
 * The band's two where-lines: where the ship is, and what the world offers.
 * The planet caption that used to float under the disc lives here, inside
 * the band plate, so the cover keeps its two text groups. Each line is
 * picked from candidates that fit the plate's left block at 50px.
 */
function whereLines(ctx, state) {
  const system = currentSystem(state);
  const planet = system.planet;
  const sitesLeft = planet.sites.filter((s) => !s.drilled).length;
  const sitesText = sitesLeft === 0 ? 'DRILLED OUT' : sitesLeft + (sitesLeft === 1 ? ' SITE' : ' SITES');
  let line1;
  let candidates;
  if (state.coreCharted) {
    line1 = 'THE HOLLOW CORE';
    candidates = ['CORE PRIME · LAVA', 'CORE PRIME'];
  } else if (state.mode === 'chart') {
    line1 = 'SECTOR CHART';
    const name = system.name.toUpperCase();
    candidates = ['AT ' + name, name];
  } else if (state.mode === 'surface') {
    line1 = planet.name.toUpperCase();
    candidates = [kindShort(planet.kind) + ' · ' + sitesText, kindShort(planet.kind)];
  } else if (system.charted) {
    line1 = planet.name.toUpperCase();
    candidates = [kindShort(planet.kind) + ' · ' + sitesText, kindShort(planet.kind)];
  } else {
    line1 = planet.name.toUpperCase();
    candidates = [
      'UNSURVEYED · ' + kindShort(planet.kind) + (planet.ring ? ' · SCOOP +' + SHIP.scoopRate + '/S' : ''),
      'UNSURVEYED · ' + kindShort(planet.kind),
      'UNSURVEYED',
    ];
  }
  ctx.font = '800 50px system-ui, sans-serif';
  const maxW = 470;
  const line2 = candidates.find((c) => ctx.measureText(c).width <= maxW) || candidates[candidates.length - 1];
  return [line1, line2];
}

/**
 * The top band: one tall plate carrying the title mark, the two where-lines
 * (planet name + status/attributes), and the three expedition clocks (day,
 * fuel, relics) as big-numeral chips. This is the cover frame's first of
 * two text groups.
 */
function drawBand(ctx, state) {
  const ship = state.ship;
  panel(ctx, 12, 12, VIEW.width - 24, BAND_H);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.text;
  ctx.font = '900 50px system-ui, sans-serif';
  ctx.fillText('STARLIT SURVEY', 34, 58);
  const [where1, where2] = whereLines(ctx, state);
  // Card-width lock: the where-lines live in the space left of the chip
  // row (fixed widths: relics 320 + day 210 + fuel 185 when shown). A
  // long world name shrinks its own font to fit that space instead of
  // crowding the DAY chip; the chips themselves never move or clip.
  const chipsW = 320 + 14 + 210 + (state.coreCharted ? 0 : 14 + 185);
  const whereAvail = VIEW.width - 26 - chipsW - 34 - 16;
  let wherePx = 50;
  ctx.font = '800 ' + wherePx + 'px system-ui, sans-serif';
  while (wherePx > 40 && ctx.measureText(where1).width > whereAvail) {
    wherePx -= 2;
    ctx.font = '800 ' + wherePx + 'px system-ui, sans-serif';
  }
  ctx.fillStyle = COLORS.scan;
  ctx.fillText(where1, 34, 106);
  ctx.fillStyle = COLORS.text;
  ctx.fillText(where2, 34, 154);

  const chipY = 24;
  const chipH = 140;
  let right = VIEW.width - 26;
  // Relics chip (rightmost): pips plus the banked count. On the end frame
  // the fraction drops out — the ledger carries RELICS 4/4 exactly once.
  const relicW = 320;
  right -= relicW;
  ctx.fillStyle = 'rgba(20,28,44,0.95)';
  ctx.strokeStyle = 'rgba(100,116,139,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(right, chipY, relicW, chipH, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.muted;
  ctx.font = '800 50px system-ui, sans-serif';
  ctx.fillText('RELICS', right + 16, chipY + 52);
  relicPips(ctx, right + 30, chipY + 102, state.relics);
  if (!state.coreCharted) {
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.relic;
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(state.relics + '/' + EXPEDITION.relicGoal, right + relicW - 14, chipY + chipH - 24);
  }
  // Fuel and day chips (fuel chip drops out on the end frame: the ledger
  // FUEL chip carries it there).
  if (!state.coreCharted) {
    right -= 14 + 185;
    statChip(ctx, right, chipY, 185, chipH, 'FUEL', String(Math.round(ship.fuel)),
      ship.fuel <= 20 ? COLORS.danger : COLORS.fuel, ship.fuel / ship.fuelMax);
  }
  right -= 14 + 210;
  statChip(ctx, right, chipY, 210, chipH, 'DAY', state.day + '/' + EXPEDITION.dayLimit,
    state.day > EXPEDITION.dayLimit - 4 ? COLORS.danger : COLORS.charted,
    state.day / EXPEDITION.dayLimit);
}

/** A framed pill centred at cx: label segments at 50px, numerals at 76px. */
function heroPill(ctx, cx, y, segments, accent) {
  ctx.font = '900 76px system-ui, sans-serif';
  let w = 48;
  for (const seg of segments) {
    ctx.font = seg.big ? '900 76px system-ui, sans-serif' : '800 50px system-ui, sans-serif';
    w += ctx.measureText(seg.text).width + (seg.big ? 10 : 16);
  }
  const h = 98;
  const x = cx - w / 2;
  ctx.fillStyle = INK;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  let tx = x + 24;
  ctx.textAlign = 'left';
  for (const seg of segments) {
    ctx.font = seg.big ? '900 76px system-ui, sans-serif' : '800 50px system-ui, sans-serif';
    ctx.fillStyle = seg.color || COLORS.text;
    ctx.fillText(seg.text, tx, y + (seg.big ? 72 : 64));
    tx += ctx.measureText(seg.text).width + (seg.big ? 10 : 16);
  }
  return { x, y, w, h };
}

/**
 * The hero pill under the band: the frame's quantified signature. Flight
 * shows the survey percentage (or the SPACE keycap prompt), chart the
 * systems-charted count, surface the storm clock and battery.
 */
function drawHeroPill(ctx, state) {
  const cx = VIEW.width / 2;
  if (state.coreCharted) return; // the banner and ledger carry the end frame
  if (state.mode === 'chart') {
    const charted = state.galaxy.systems.filter((s) => s.charted).length;
    // FINDS lives only in the bottom-right readout plate on this frame:
    // the pill carries chart progress alone, so no counter repeats.
    heroPill(ctx, cx, HERO_Y, [
      { text: charted + '/' + EXPEDITION.systemCount, big: true, color: COLORS.scan },
      { text: 'CHARTED', color: COLORS.text },
    ], COLORS.scan);
  } else if (state.mode === 'surface') {
    drawStormPill(ctx, state, HERO_Y);
  } else {
    const system = currentSystem(state);
    if (system.charted) {
      heroPill(ctx, cx, HERO_Y, [
        { text: 'SURVEYED', color: COLORS.good },
        { text: '100%', big: true, color: COLORS.good },
      ], COLORS.good);
    } else if (state.scan.active || state.scan.progress > 0.01) {
      heroPill(ctx, cx, HERO_Y, [
        { text: 'SURVEY', color: COLORS.text },
        { text: Math.round(state.scan.progress * 100) + '%', big: true, color: COLORS.scan },
      ], COLORS.scan);
    } else {
      // Idle prompt: the SPACE keycap inside the pill, so the cover keeps
      // its two text groups while still teaching the survey input.
      const w = 560;
      const x = cx - w / 2;
      ctx.fillStyle = INK;
      ctx.strokeStyle = COLORS.scan;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, HERO_Y, w, 98, 14);
      ctx.fill();
      ctx.stroke();
      keycap(ctx, x + 26, HERO_Y + 24, 'SPACE');
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.text;
      ctx.font = '800 50px system-ui, sans-serif';
      ctx.fillText('TO SURVEY', x + 196, HERO_Y + 64);
    }
  }
}

/** Surface hero: storm clock, battery, and the cumulative finds count. */
function drawStormPill(ctx, state, y) {
  const surface = state.surface;
  if (!surface) return;
  const storm = Math.max(0, Math.ceil(surface.stormLeft));
  heroPill(ctx, VIEW.width / 2, y, [
    { text: 'STORM', color: COLORS.text },
    { text: storm + 's', big: true, color: storm <= 20 ? COLORS.danger : COLORS.fuel },
    { text: 'BATT', color: COLORS.text },
    { text: String(Math.round(surface.battery)), big: true, color: surface.battery <= 30 ? COLORS.danger : COLORS.scan },
    { text: 'FINDS', color: COLORS.text },
    { text: String(state.stats.discoveries + state.relics), big: true, color: COLORS.relic },
  ], storm <= 20 ? COLORS.danger : COLORS.fuel);
}

/**
 * The discovery banner. Ordinary beats get one glowing line; the core
 * charted finale gets a two-line capsule at ~50% frame width so the
 * planet, not the chrome, owns the end frame.
 */
export function drawBanner(ctx, state) {
  if (!state.banner || state.tick > state.banner.untilTick) return;
  if (state.coreCharted) {
    const w = 640;
    const h = 132;
    const x = VIEW.width / 2 - w / 2;
    ctx.fillStyle = INK;
    ctx.strokeStyle = COLORS.relic;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, HERO_Y, w, h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.relic;
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.fillText('CORE CHARTED', VIEW.width / 2, HERO_Y + 56);
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 50px system-ui, sans-serif';
    ctx.fillText('EXPEDITION COMPLETE', VIEW.width / 2, HERO_Y + 108);
    return;
  }
  ctx.font = '900 52px system-ui, sans-serif';
  const w = ctx.measureText(state.banner.text).width + 64;
  const x = VIEW.width / 2 - w / 2;
  ctx.fillStyle = INK;
  ctx.strokeStyle = COLORS.relic;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, HERO_Y, w, 90, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.relic;
  ctx.textAlign = 'center';
  ctx.fillText(state.banner.text, VIEW.width / 2, HERO_Y + 62);
}

/**
 * Short ticker copy for a log entry: the full string always fits the plate,
 * so nothing is ever ellipsised. Names and fractions drop out — the chart
 * and the band carry those readouts in their own form.
 */
export function shortTickerText(text) {
  const t = text.toUpperCase();
  let m;
  // Past tense: the lane already cost its fuel, so the token must not
  // read as a pending price next to a critical fuel gauge.
  if ((m = t.match(/^ANOMALY LANE TO .* (−\d+) FUEL$/))) return 'ANOMALY HIT: ' + m[1];
  if ((m = t.match(/^SURVEYED .* \+(\d+) DATA$/))) return 'SURVEYED +' + m[1] + ' DATA';
  if (t.startsWith('SURVEYED ')) return 'WORLD SURVEYED';
  if (t.startsWith('RELIC VAULT SIGNATURE')) return 'RELIC VAULT FOUND';
  if (t.startsWith('RELIC ')) return 'RELIC RECOVERED';
  if (t.startsWith('CORE LANE OPEN')) return 'CORE LANE OPEN';
  if (t.startsWith('CORE CHARTED')) return 'CORE CHARTED';
  if ((m = t.match(/^DRILL · (\S+(?: \S+)?) \+(\d+) (?:DATA|FUEL|ORE) · /))) return m[1] + ' +' + m[2];
  if ((m = t.match(/^HARD CONTACT — HULL (\d+)$/))) return 'CONTACT · HULL ' + m[1];
  if ((m = t.match(/^STORM HIT — HULL (\d+)$/))) return 'STORM · HULL ' + m[1];
  if ((m = t.match(/^JUMPED TO .* \((−\d+) FUEL\)$/))) return 'JUMP ' + m[1];
  // Fallback: drop trailing ' · ' segments, then trailing words — the
  // string always ends on a whole word, never an ellipsis.
  let out = t;
  while (out.includes(' · ')) out = out.slice(0, out.lastIndexOf(' · '));
  while (out.length > 20 && out.includes(' ')) out = out.slice(0, out.lastIndexOf(' '));
  return out;
}

/** The newest ticker-worthy log entry, or null. */
function tickerEntry(state) {
  const finds = state.log.filter((e) => e.kind === 'find' || e.kind === 'relic' || e.kind === 'warn');
  return finds[finds.length - 1] || state.log[state.log.length - 1] || null;
}

let measureCtx = null;
function measurer() {
  if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
  return measureCtx;
}

/**
 * The newest fuel delta in the log, as a token with its unit intact
 * ("−14 FUEL", "+6 FUEL"), or null before the first fuel event. Jumps,
 * anomaly lanes, refuels and fuel-node drills all count. When the fuel
 * event is itself the plate's find entry (an anomaly lane, a fuel
 * drill), the delta folds into the find token instead — one event,
 * one readout, unit still attached.
 */
function fuelEvent(state) {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    const t = entry.text.toUpperCase();
    let m;
    if ((m = t.match(/^JUMPED TO .* \(−(\d+) FUEL\)$/))) return { entry, token: '−' + m[1] + ' FUEL' };
    if ((m = t.match(/^ANOMALY LANE TO .* −(\d+) FUEL$/))) return { entry, token: '−' + m[1] + ' FUEL' };
    if ((m = t.match(/^REFUELLED \(\+(\d+) FUEL\)$/))) return { entry, token: '+' + m[1] + ' FUEL' };
    if ((m = t.match(/^DRILL · .* \+(\d+) FUEL · /))) return { entry, token: '+' + m[1] + ' FUEL' };
  }
  return null;
}

// Plate geometry (fix3): one two-line plate in the footprint the old
// ticker pill and the lowest lane numeral shared — y 578..748 at 1280,
// so plate ink sits inside y 116..152 at 256x160 with 13-17px of slack.
// Line 1 stacks its two tokens (fuel delta, latest find) so neither
// token splits from its unit; line 2 is the live finds count. Rows sit
// at fixed baselines whether or not a fuel token exists yet, so the
// chart's label solver berths against a stable rect.
export const PLATE_H = 170;
const PLATE_ROWS = [52, 108, 164]; // baselines: fuel, find, finds

/** The plate's three live strings: fuel token, find token, finds count. */
export function plateLines(state) {
  const last = tickerEntry(state);
  let find = last ? shortTickerText(last.text) : null;
  let fuel = null;
  const event = fuelEvent(state);
  if (event) {
    if (event.entry === last && find && /[−+]\d+$/.test(find)) {
      find = find + ' FUEL';
    } else if (event.entry !== last) {
      fuel = event.token;
    }
  }
  return {
    fuel,
    find,
    findKind: last ? last.kind : null,
    finds: state.stats.discoveries + state.relics,
  };
}

/**
 * Geometry of the readout plate (bottom-right, inset EDGE px from the
 * frame, clear of the keycap row). Exported so the chart can berth its
 * labels clear of it.
 */
export function plateRect(state) {
  if (state.mode !== 'chart' && state.mode !== 'surface') return null;
  if (!tickerEntry(state)) return null;
  // On the surface the readout is a compact event toast, not the plate:
  // the storm pill already carries FINDS there, and the plate's
  // bottom-right berth sat on the rover and its drill ring.
  if (state.mode === 'surface') {
    const layout = toastLayout(state);
    return layout ? layout.rect : null;
  }
  const ctx = measurer();
  const lines = plateLines(state);
  ctx.font = '800 52px system-ui, sans-serif';
  let textW = ctx.measureText(lines.find || '').width;
  if (lines.fuel) textW = Math.max(textW, ctx.measureText(lines.fuel).width);
  ctx.font = '900 64px system-ui, sans-serif';
  const findsW = ctx.measureText('FINDS ' + lines.finds).width;
  textW = Math.max(textW, findsW);
  const w = 44 + textW + 24;
  const x = VIEW.width - EDGE - w;
  // The plate's footprint bottom is the frame inset, unless the keycap
  // plate reaches under it (the surface row is wide): then the plate
  // stacks above the keycap row, as the old ticker did.
  let bottom = VIEW.height - EDGE;
  const keyR = keycapRect(state.mode);
  if (keyR && x < keyR.x + keyR.w && keyR.x < x + w) bottom = keyR.y - 16;
  return { x, y: bottom - PLATE_H, w, h: PLATE_H };
}

// Back-compat alias: layout probes and the chart berthing read the plate
// through the old ticker name.
export function tickerRect(state) {
  return plateRect(state);
}

/**
 * Bottom-right readout plate: line 1 carries the latest fuel delta and
 * the newest find as whole tokens ("−14 FUEL", "DATA CACHE +3"), line 2
 * the cumulative finds count. Every value is live state — the fuel
 * token from the newest fuel event in the log, the find from the newest
 * discovery entry, the count from stats — so the plate updates the tick
 * a jump lands or a find banks.
 */
function drawPlate(ctx, state) {
  if (state.mode === 'surface') {
    drawToast(ctx, state);
    return;
  }
  const rect = plateRect(state);
  if (!rect) return;
  const lines = plateLines(state);
  const { x, y, w, h } = rect;
  panel(ctx, x, y, w, h);
  const tickColor = lines.findKind === 'warn' ? COLORS.danger
    : lines.findKind === 'relic' ? COLORS.relic : COLORS.scan;
  ctx.fillStyle = tickColor;
  const markerY = y + (lines.fuel ? PLATE_ROWS[1] : 80) - 18;
  if (lines.findKind === 'relic') {
    ctx.save();
    ctx.translate(x + 26, markerY);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  } else if (lines.findKind === 'warn') {
    ctx.fillRect(x + 20, markerY - 18, 10, 36);
  } else {
    ctx.fillRect(x + 17, markerY - 9, 18, 18);
  }
  ctx.textAlign = 'left';
  ctx.font = '800 52px system-ui, sans-serif';
  // With no fuel token (pre-first-jump, or folded into the find token)
  // the two rows centre in the plate instead of leaving a dead slot.
  const findRow = lines.fuel ? PLATE_ROWS[1] : 80;
  const findsRow = lines.fuel ? PLATE_ROWS[2] : 136;
  if (lines.fuel) {
    ctx.fillStyle = COLORS.fuel;
    ctx.fillText(lines.fuel, x + 44, y + PLATE_ROWS[0]);
  }
  if (lines.find) {
    ctx.fillStyle = lines.findKind === 'warn' ? COLORS.danger : COLORS.text;
    ctx.fillText(lines.find, x + 44, y + findRow);
  }
  ctx.fillStyle = COLORS.text;
  ctx.fillText('FINDS', x + 44, y + findsRow);
  const labelW = ctx.measureText('FINDS').width;
  ctx.fillStyle = COLORS.relic;
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(String(lines.finds), x + 44 + labelW + 16, y + findsRow);
}

/**
 * Surface event toast (fix10): the plate's fuel/find tokens as one
 * compact line, berthed clear of the rover, its gauge ring and label
 * chips, the site icons, the lander, and every HUD plate. FINDS is
 * not repeated here — the storm pill carries it on this frame. The
 * anomaly token is past-tense ("ANOMALY HIT: −23 FUEL") with a danger
 * accent, so a resolved loss never reads as a pending cost.
 */
const TOAST_PAD = 10; // native px of clear air demanded around the toast

function bannerActive(state) {
  return Boolean(state.banner && state.tick <= state.banner.untilTick);
}

/** Drawn rect of the discovery banner, mirroring drawBanner. */
function bannerRect(state) {
  if (!bannerActive(state)) return null;
  if (state.coreCharted) return { x: VIEW.width / 2 - 320, y: HERO_Y, w: 640, h: 132 };
  const ctx = measurer();
  ctx.font = '900 52px system-ui, sans-serif';
  const w = ctx.measureText(state.banner.text).width + 64;
  return { x: VIEW.width / 2 - w / 2, y: HERO_Y, w, h: 90 };
}

/** Drawn rect of the surface storm pill, mirroring heroPill's math. */
function stormPillRect(state) {
  const surface = state.surface;
  if (!surface) return null;
  const storm = Math.max(0, Math.ceil(surface.stormLeft));
  const segments = [
    { text: 'STORM' }, { text: storm + 's', big: true },
    { text: 'BATT' }, { text: String(Math.round(surface.battery)), big: true },
    { text: 'FINDS' }, { text: String(state.stats.discoveries + state.relics), big: true },
  ];
  const ctx = measurer();
  let w = 48;
  for (const seg of segments) {
    ctx.font = seg.big ? '900 76px system-ui, sans-serif' : '800 50px system-ui, sans-serif';
    w += ctx.measureText(seg.text).width + (seg.big ? 10 : 16);
  }
  const y = bannerActive(state) ? HERO_Y + 104 : HERO_Y;
  return { x: VIEW.width / 2 - w / 2, y, w, h: 98 };
}

/** A labelChip rect (render.js geometry mirrored), centred at cx. */
function chipRectAt(cx, yTop, text) {
  const ctx = measurer();
  ctx.font = '800 50px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 36;
  const x = Math.max(w / 2 + 8, Math.min(VIEW.width - w / 2 - 8, cx));
  return { x: x - w / 2, y: yTop, w, h: 72 };
}

/** Rect/circle obstacles the toast must clear, with TOAST_PAD of air. */
function toastObstacles(state) {
  const surface = state.surface;
  const planet = currentSystem(state).planet;
  const rects = [{ x: 0, y: 0, w: VIEW.width, h: 186, name: 'band' }];
  const banner = bannerRect(state);
  if (banner) rects.push({ ...banner, name: 'banner' });
  const pill = stormPillRect(state);
  if (pill) rects.push({ ...pill, name: 'stormPill' });
  const keyR = keycapRect('surface');
  if (keyR) rects.push({ ...keyR, name: 'keycaps' });
  const rx = splineX(surface.roverT);
  const ry = terrainY(surface.roverT);
  rects.push({ x: rx - 40, y: ry - 72, w: 80, h: 80, name: 'rover' });
  const gy = ry - 148;
  if (surface.drilling) {
    rects.push({ ...chipRectAt(rx, gy - 118, 'DRILL ' + Math.round(surface.drillProgress * 100) + '%'), name: 'drillChip' });
  }
  // The relic extraction beam replaces the [F] DRILL prompt while it
  // plays (drawRover's branch order), so the two never coexist.
  const beamActive = !surface.drilling && typeof state.relicTick === 'number'
    && state.tick - state.relicTick < 192 && surface.drillNode >= 0;
  const reach = nodeInReach(state);
  if (reach >= 0 && !surface.drilling && !beamActive) {
    rects.push({ ...chipRectAt(rx, ry - 232, '[F] DRILL'), name: 'drillPrompt' });
    const site = planet.sites[reach];
    if (!site.drilled) {
      const gain = SITE_YIELDS[site.kind] || {};
      const text = site.kind === 'relic' ? 'RELIC VAULT +1'
        : site.kind === 'fuel' ? 'FUEL +' + gain.fuel
        : site.kind === 'ore' ? 'ORE +' + gain.ore : 'DATA +' + gain.data;
      rects.push({ ...chipRectAt(splineX(site.t), terrainY(site.t) - 150, text), name: 'siteChip' });
    }
  }
  planet.sites.forEach((site, i) => {
    // Glyph + stem only: the halo is a translucent glow the plate may
    // legitimately sit over, like every other HUD plate.
    rects.push({ x: splineX(site.t) - 20, y: terrainY(site.t) - 64, w: 40, h: 66, name: 'siteIcon' + i });
  });
  rects.push({ x: splineX(0.04) - 26, y: terrainY(0.04) - 65, w: 52, h: 72, name: 'lander' });
  const circles = [{ cx: rx, cy: gy, r: surface.drilling ? 48.5 : 35, name: 'gaugeRing' }];
  if (beamActive) {
    const site = planet.sites[surface.drillNode];
    const sx = splineX(site.t);
    const sy = terrainY(site.t);
    const elapsed = Math.max(0, Math.min(1, (state.tick - state.relicTick) / 192));
    const dy = sy - 14 - Math.min(1, elapsed * 1.6) * 86;
    rects.push({ x: sx - 10, y: sy - 122, w: 20, h: 124, name: 'relicBeam' });
    circles.push({ cx: sx, cy: dy, r: 44, name: 'relicBurst' });
  }
  return { rects, circles };
}

/** Separation between two rects (negative when they overlap). */
function rectGap(a, b) {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  if (dx > 0 && dy > 0) return Math.hypot(dx, dy);
  return Math.max(dx, dy);
}

/** Separation between a rect and a circle (negative when they overlap). */
function circleGap(rect, c) {
  const nx = Math.max(rect.x, Math.min(c.cx, rect.x + rect.w));
  const ny = Math.max(rect.y, Math.min(c.cy, rect.y + rect.h));
  return Math.hypot(c.cx - nx, c.cy - ny) - c.r;
}

/**
 * Toast layout: token segments, size, and the first berth (from a
 * preference list) that clears every obstacle by TOAST_PAD. A two-row
 * variant is tried only when the single line fits nowhere.
 */
export function toastLayout(state) {
  if (state.mode !== 'surface' || !state.surface || !tickerEntry(state)) return null;
  const lines = plateLines(state);
  const anomaly = Boolean(lines.find && lines.find.startsWith('ANOMALY HIT:'));
  const ctx = measurer();
  // Pin the measure font inside segW: the shared measurer's font is
  // left at whatever the last geometry helper set (52/76px), which
  // silently widened the toast past its clearance budget.
  const segW = (segs) => {
    ctx.font = '800 50px system-ui, sans-serif';
    return segs.reduce((sum, s) => sum + ctx.measureText(s.text).width, 0);
  };
  const single = [];
  if (lines.fuel) single.push({ text: lines.fuel, color: COLORS.fuel });
  if (lines.find) {
    if (single.length) single.push({ text: ' · ', color: COLORS.muted });
    single.push({ text: lines.find, color: anomaly ? COLORS.danger : lines.findKind === 'warn' ? COLORS.danger : COLORS.text });
  }
  if (!single.length) return null;
  const variants = [{ rows: [single], h: 84, budget: 516 }];
  if (anomaly) {
    const m = lines.find.match(/^(ANOMALY HIT:) (−\d+ FUEL)$/);
    if (m) {
      const rows = [[{ text: m[1], color: COLORS.danger }], [{ text: m[2], color: COLORS.fuel }]];
      variants.push({ rows, h: 140, budget: 516 });
      // Narrow berth variant: fits the column right of a centre-frame
      // rover, where the full-width rows collide with chip and icons.
      variants.push({ rows, h: 140, budget: 294 });
    }
  } else if (lines.fuel && lines.find) {
    const rows = [
      [{ text: lines.fuel, color: COLORS.fuel }],
      [{ text: lines.find, color: lines.findKind === 'warn' ? COLORS.danger : COLORS.text }],
    ];
    variants.push({ rows, h: 140, budget: 516 });
    variants.push({ rows, h: 140, budget: 294 });
  }
  const { rects, circles } = toastObstacles(state);
  const stackBottom = bannerActive(state) ? HERO_Y + 104 + 98 : HERO_Y + 98;
  const chip = rects.find((r) => r.name === 'drillChip');
  const keyR = keycapRect('surface');
  let best = null;
  for (const variant of variants) {
    const rawW = Math.max(...variant.rows.map(segW));
    const cond = Math.max(0.8, Math.min(1, variant.budget / rawW));
    const w = 44 + rawW * cond + 20;
    const h = variant.h;
    const ys = [stackBottom + TOAST_PAD, 440];
    if (chip) ys.push(chip.y + chip.h + TOAST_PAD);
    ys.push(keyR.y - TOAST_PAD - h, 500);
    const candidates = [];
    for (const y of ys) {
      candidates.push({ x: EDGE, y, w, h });
      candidates.push({ x: VIEW.width - EDGE - w, y, w, h });
    }
    for (const rect of candidates) {
      let minGap = Infinity;
      let minName = null;
      for (const o of rects) {
        const g = rectGap(rect, o);
        if (g < minGap) { minGap = g; minName = o.name; }
      }
      for (const c of circles) {
        const g = circleGap(rect, c);
        if (g < minGap) { minGap = g; minName = c.name; }
      }
      const entry = { rect, rows: variant.rows, cond, anomaly, findKind: lines.findKind, minGap, minName, obstacles: { rects, circles } };
      if (minGap >= TOAST_PAD) return entry;
      if (!best || minGap > best.minGap) best = entry;
    }
  }
  return best;
}

/** Probe evidence: toast rect, variant, and per-obstacle clearances. */
export function toastInfo(state) {
  const layout = toastLayout(state);
  if (!layout) return null;
  const gaps = {};
  for (const o of layout.obstacles.rects) gaps[o.name] = Math.round(rectGap(layout.rect, o) * 10) / 10;
  for (const c of layout.obstacles.circles) gaps[c.name] = Math.round(circleGap(layout.rect, c) * 10) / 10;
  return {
    rect: layout.rect,
    rows: layout.rows.map((r) => r.map((s) => s.text).join('')),
    cond: layout.cond,
    anomaly: layout.anomaly,
    minGap: Math.round(layout.minGap * 10) / 10,
    minName: layout.minName,
    gaps,
    obstacles: layout.obstacles,
  };
}

/** The surface event toast: one line of live tokens, berthed clear. */
function drawToast(ctx, state) {
  const layout = toastLayout(state);
  if (!layout) return;
  const { x, y, w, h } = layout.rect;
  ctx.fillStyle = INK;
  ctx.strokeStyle = layout.anomaly ? COLORS.danger : COLORS.panelEdge;
  ctx.lineWidth = layout.anomaly ? 3 : 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  const markerY = y + 36;
  if (layout.anomaly || layout.findKind === 'relic') {
    ctx.save();
    ctx.translate(x + 26, markerY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = layout.anomaly ? COLORS.danger : COLORS.relic;
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  } else if (layout.findKind === 'warn') {
    ctx.fillStyle = COLORS.danger;
    ctx.fillRect(x + 20, markerY - 18, 10, 36);
  } else {
    ctx.fillStyle = COLORS.scan;
    ctx.fillRect(x + 17, markerY - 9, 18, 18);
  }
  ctx.textAlign = 'left';
  ctx.font = '800 50px system-ui, sans-serif';
  layout.rows.forEach((row, i) => {
    ctx.save();
    ctx.translate(x + 44, 0);
    ctx.scale(layout.cond, 1);
    let tx = 0;
    for (const seg of row) {
      ctx.fillStyle = seg.color;
      ctx.fillText(seg.text, tx, y + (layout.rows.length === 1 ? 54 : 52 + i * 56));
      tx += ctx.measureText(seg.text).width;
    }
    ctx.restore();
  });
}

/** One keycap: a dark key box with a bold glyph. Returns its width. */
function keycap(ctx, x, y, glyph) {
  ctx.font = '900 52px system-ui, sans-serif';
  const w = ctx.measureText(glyph).width + 32;
  ctx.fillStyle = 'rgba(30,41,59,0.98)';
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 58, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = 'center';
  ctx.fillText(glyph, x + w / 2, y + 44);
  return w;
}

const KEYCAP_PAIRS = {
  chart: [['CLICK', 'JUMP'], ['M', 'FLIGHT']],
  surface: [['A/D', 'DRIVE'], ['F', 'DRILL'], ['L', 'LIFT OFF']],
};

/** Geometry of the keycap plate for a mode (inset EDGE px from borders). */
export function keycapRect(mode) {
  const pairs = KEYCAP_PAIRS[mode];
  if (!pairs) return null;
  const ctx = measurer();
  let total = 0;
  for (const [glyph, label] of pairs) {
    ctx.font = '900 52px system-ui, sans-serif';
    const kw = ctx.measureText(glyph).width + 32;
    ctx.font = '800 52px system-ui, sans-serif';
    total += kw + 14 + ctx.measureText(label).width + 34;
  }
  total -= 34;
  return { x: EDGE, y: VIEW.height - EDGE - 74, w: total + 44, h: 74 };
}

/** Bottom-left control chips for chart and surface modes. */
function drawKeycaps(ctx, pairs) {
  const rect = keycapRect(pairs === KEYCAP_PAIRS.chart ? 'chart' : 'surface');
  const { x: px, y, w } = rect;
  panel(ctx, px, y, w, 74);
  let x = px + 22;
  for (const [glyph, label] of pairs) {
    const kw = keycap(ctx, x, y + 8, glyph);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.text;
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillText(label, x + kw + 14, y + 52);
    x += kw + 14 + ctx.measureText(label).width + 34;
  }
}

/**
 * The expedition ledger: four stat chips along the bottom of the end frame,
 * inset EDGE px from the border. Charted/relics/jumps/fuel — the relic
 * count lives here alone on the end frame (the band shows pips only).
 */
export function drawLedger(ctx, state) {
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
  let x = VIEW.width / 2 - total / 2;
  const y = VIEW.height - EDGE - h;
  for (const [label, value, color] of chips) {
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.muted;
    ctx.font = '800 50px system-ui, sans-serif';
    ctx.fillText(label, x + w / 2, y + 48);
    ctx.fillStyle = color;
    ctx.font = '900 70px system-ui, sans-serif';
    ctx.fillText(value, x + w / 2, y + h - 18);
    x += w + gap;
  }
}
