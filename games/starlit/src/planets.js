// planets.js — procedural planet art: each world is painted once onto an offscreen
// canvas from its art seed — banded gas giants, cratered rock, ice, ocean and lava —
// with a terminator shadow and atmosphere rim, so planets read as places, not discs.

import { rngFor, rngInt, rngRange } from './rng.js';

const spriteCache = new Map();

const PALETTES = {
  rocky: { base: ['#8a6a4f', '#6f5340', '#57402f'], accent: '#a8835f', rim: 'rgba(214,178,132,0.55)' },
  gas: { base: ['#f4dc9f', '#e0b96f', '#b08a4e'], accent: '#f7e8c0', rim: 'rgba(248,224,168,0.75)' },
  ice: { base: ['#bfe3f2', '#93c4dc', '#6f9fc0'], accent: '#e8f6fd', rim: 'rgba(200,235,255,0.65)' },
  ocean: { base: ['#6fb0e8', '#4a8ccb', '#3570aa'], accent: '#a8d4f5', rim: 'rgba(160,215,255,0.7)' },
  lava: { base: ['#bb8266', '#96604c', '#6f4238'], accent: '#ffb37a', rim: 'rgba(255,180,120,0.8)' },
};

/** Paint (or fetch from cache) the sprite for a planet at the given pixel size. */
export function planetSprite(planet, size) {
  const key = planet.artSeed + ':' + planet.kind + ':' + size;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  paintPlanet(ctx, planet, size);
  spriteCache.set(key, canvas);
  return canvas;
}

/** Draw a planet centred at (x, y) with radius r, plus its ring when it has one. */
export function drawPlanet(ctx, planet, x, y, r, tick) {
  const sprite = planetSprite(planet, 512);
  // Warm limb bloom behind gas giants and lava worlds: the disc must hold
  // its silhouette against the starfield at thumbnail size, not blend in.
  if (planet.kind === 'gas' || planet.kind === 'lava') {
    const bloom = ctx.createRadialGradient(x, y, r * 0.55, x, y, r * 1.45);
    if (planet.kind === 'gas') {
      bloom.addColorStop(0, 'rgba(240,205,130,0.20)');
      bloom.addColorStop(0.7, 'rgba(230,180,100,0.08)');
    } else {
      bloom.addColorStop(0, 'rgba(255,140,70,0.24)');
      bloom.addColorStop(0.7, 'rgba(255,110,50,0.10)');
    }
    bloom.addColorStop(1, 'rgba(255,140,70,0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.ring) drawRing(ctx, x, y, r, false);
  ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
  if (planet.ring) drawRing(ctx, x, y, r, true);
  // Moons: small cratered companions on slow deterministic orbits.
  const rng = rngFor(planet.artSeed, 'moons');
  for (let i = 0; i < planet.moons; i++) {
    const orbit = r * (1.7 + i * 0.55);
    const phase = rngRange(rng, 0, Math.PI * 2) + tick * 0.00035 * (i + 1);
    const mx = x + Math.cos(phase) * orbit;
    const my = y + Math.sin(phase) * orbit * 0.42;
    const mr = Math.max(7, r * 0.16);
    // A faint halo lifts the moon off the starfield at small sizes.
    const halo = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 2.1);
    halo.addColorStop(0, 'rgba(200,218,240,0.16)');
    halo.addColorStop(1, 'rgba(200,218,240,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2.1, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(mx - mr * 0.4, my - mr * 0.4, mr * 0.2, mx, my, mr);
    grad.addColorStop(0, '#cfd6de');
    grad.addColorStop(1, '#5d6672');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The scoopable ring of a gas giant, drawn behind then in front of the disc. */
function drawRing(ctx, x, y, r, front) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.32);
  ctx.strokeStyle = 'rgba(230,205,160,0.5)';
  ctx.lineWidth = r * 0.16;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.62, front ? 0.15 : Math.PI + 0.15, front ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,170,120,0.3)';
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.86, front ? 0.15 : Math.PI + 0.15, front ? Math.PI - 0.15 : Math.PI * 2 - 0.15);
  ctx.stroke();
  ctx.restore();
}

/** Paint one planet disc: base gradient, surface detail by kind, terminator, rim. */
function paintPlanet(ctx, planet, size) {
  const rng = rngFor(planet.artSeed, 'surface');
  const palette = PALETTES[planet.kind] || PALETTES.rocky;
  const c = size / 2;
  const r = size / 2 - 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();

  const base = ctx.createRadialGradient(c - r * 0.45, c - r * 0.45, r * 0.15, c, c, r * 1.15);
  base.addColorStop(0, palette.base[0]);
  base.addColorStop(0.55, palette.base[1]);
  base.addColorStop(1, palette.base[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  if (planet.kind === 'gas') paintBands(ctx, rng, palette, size, c, r);
  else if (planet.kind === 'ocean') paintOcean(ctx, rng, palette, size, c, r);
  else if (planet.kind === 'lava') paintLava(ctx, rng, palette, size, c, r);
  else if (planet.kind === 'ice') paintIce(ctx, rng, palette, size, c, r);
  else paintRocky(ctx, rng, palette, size, c, r);

  // Specular sheen on the lit limb: a soft highlight upper-left so the disc
  // reads as a sphere even shrunk to contact-sheet size.
  const sheen = ctx.createRadialGradient(c - r * 0.42, c - r * 0.42, 0, c - r * 0.42, c - r * 0.42, r * 0.85);
  sheen.addColorStop(0, 'rgba(255,252,240,0.40)');
  sheen.addColorStop(0.55, 'rgba(255,252,240,0.14)');
  sheen.addColorStop(1, 'rgba(255,252,240,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  // Terminator: the night side falls away to the lower right, with a crisp
  // edge so the lit crescent separates cleanly at thumbnail size. The
  // gradient is concentric at the light centre: offset-centre radial
  // gradients whose start circle pokes outside the end circle invert the
  // cone and paint night alpha over the lit limb.
  const term = ctx.createRadialGradient(c - r * 0.5, c - r * 0.5, r * 0.3, c - r * 0.5, c - r * 0.5, r * 1.9);
  term.addColorStop(0, 'rgba(0,0,0,0)');
  term.addColorStop(0.52, 'rgba(2,4,10,0.04)');
  term.addColorStop(0.78, 'rgba(2,4,10,0.34)');
  term.addColorStop(1, 'rgba(2,4,10,0.62)');
  ctx.fillStyle = term;
  ctx.fillRect(0, 0, size, size);

  // Limb darkening: the disc edge falls off all the way round, strongest on
  // the night side, so the silhouette stays round against the starfield.
  const limb = ctx.createRadialGradient(c, c, r * 0.78, c, c, r);
  limb.addColorStop(0, 'rgba(2,4,10,0)');
  limb.addColorStop(1, 'rgba(2,4,10,0.38)');
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  // Atmosphere rim on the lit edge: a wide soft glow under a bright core line.
  ctx.strokeStyle = palette.rim;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(c, c, r - 3, Math.PI * 0.72, Math.PI * 1.98);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, r - 1.5, Math.PI * 0.75, Math.PI * 1.95);
  ctx.stroke();
}

/** Gas giant: wavy horizontal bands plus a storm oval. */
function paintBands(ctx, rng, palette, size, c, r) {
  const bands = 11;
  for (let i = 0; i < bands; i++) {
    const y = (i / bands) * size + rngRange(rng, -3, 3);
    // Stronger value steps than a flat wash: alternating lit and shadowed
    // bands must still separate when the disc shrinks to thumbnail size.
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,214,0.38)' : 'rgba(74,48,20,0.34)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 16) {
      ctx.lineTo(x, y + Math.sin(x * 0.03 + i * 1.7) * 4);
    }
    ctx.lineTo(size, y + size / bands);
    ctx.lineTo(0, y + size / bands);
    ctx.closePath();
    ctx.fill();
    // A bright seam along each lit band's lower edge, like sunlit cloud tops.
    if (i % 2 === 0) {
      ctx.strokeStyle = 'rgba(255,248,226,0.30)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 16) {
        const yy = y + size / bands + Math.sin(x * 0.03 + i * 1.7) * 4;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }
  // Storm oval with a darker rim and a lit core, so it reads as weather.
  ctx.fillStyle = 'rgba(160,84,44,0.6)';
  ctx.beginPath();
  ctx.ellipse(c + r * 0.25, c + r * 0.3, r * 0.32, r * 0.175, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(226,138,82,0.65)';
  ctx.beginPath();
  ctx.ellipse(c + r * 0.25, c + r * 0.3, r * 0.26, r * 0.135, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,196,140,0.5)';
  ctx.beginPath();
  ctx.ellipse(c + r * 0.2, c + r * 0.26, r * 0.13, r * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Ocean world: cloud swirls over blue. */
function paintOcean(ctx, rng, palette, size, c, r) {
  for (let i = 0; i < 26; i++) {
    const x = rngRange(rng, 0, size);
    const y = rngRange(rng, 0, size);
    const w = rngRange(rng, 18, 60);
    ctx.fillStyle = 'rgba(255,255,255,' + rngRange(rng, 0.08, 0.22).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, w, w * 0.32, rngRange(rng, -0.4, 0.4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(94,160,96,0.5)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(rngRange(rng, c - r * 0.6, c + r * 0.6), rngRange(rng, c - r * 0.6, c + r * 0.6),
      rngRange(rng, 12, 30), rngRange(rng, 8, 18), rngRange(rng, 0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Lava world: dark crust, glowing cracks. */
function paintLava(ctx, rng, palette, size, c, r) {
  for (let i = 0; i < 14; i++) {
    let x = rngRange(rng, c - r * 0.8, c + r * 0.8);
    let y = rngRange(rng, c - r * 0.8, c + r * 0.8);
    const coreWidth = rngRange(rng, 1.8, 3.8);
    const coreAlpha = rngRange(rng, 0.65, 0.95);
    const path = [[x, y]];
    for (let s = 0; s < 5; s++) {
      x += rngRange(rng, -26, 26);
      y += rngRange(rng, -16, 16);
      path.push([x, y]);
    }
    // Two passes: a wide soft glow under a bright core, so the crack network
    // still glows when the disc is shrunk to a thumbnail.
    for (const [width, style] of [
      [coreWidth + 5, 'rgba(255,110,50,0.30)'],
      [coreWidth, 'rgba(255,150,80,' + coreAlpha.toFixed(2) + ')'],
    ]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      path.forEach(([px, py], j) => (j === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }
  }
  for (let i = 0; i < 8; i++) {
    const x = rngRange(rng, c - r * 0.7, c + r * 0.7);
    const y = rngRange(rng, c - r * 0.7, c + r * 0.7);
    const pr = rngRange(rng, 3, 8);
    const pool = ctx.createRadialGradient(x, y, 0, x, y, pr * 2.4);
    pool.addColorStop(0, 'rgba(255,150,80,0.55)');
    pool.addColorStop(0.4, 'rgba(255,100,45,0.30)');
    pool.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(x, y, pr * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Ice world: pale plains, pressure cracks. */
function paintIce(ctx, rng, palette, size, c, r) {
  for (let i = 0; i < 12; i++) {
    ctx.strokeStyle = 'rgba(90,140,180,' + rngRange(rng, 0.25, 0.5).toFixed(2) + ')';
    ctx.lineWidth = rngRange(rng, 1, 2.2);
    let x = rngRange(rng, c - r * 0.8, c + r * 0.8);
    let y = rngRange(rng, c - r * 0.8, c + r * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += rngRange(rng, -30, 30);
      y += rngRange(rng, -12, 12);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = 'rgba(255,255,255,' + rngRange(rng, 0.06, 0.16).toFixed(2) + ')';
    ctx.beginPath();
    ctx.arc(rngRange(rng, 0, size), rngRange(rng, 0, size), rngRange(rng, 6, 22), 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Rocky world: mottled regolith and craters. */
function paintRocky(ctx, rng, palette, size, c, r) {
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(60,42,28,0.16)' : 'rgba(196,158,116,0.13)';
    ctx.beginPath();
    ctx.arc(rngRange(rng, 0, size), rngRange(rng, 0, size), rngRange(rng, 4, 26), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 12; i++) {
    const x = rngRange(rng, c - r * 0.75, c + r * 0.75);
    const y = rngRange(rng, c - r * 0.75, c + r * 0.75);
    const cr = rngRange(rng, 3, 10);
    ctx.strokeStyle = 'rgba(40,28,18,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, cr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(30,20,12,0.3)';
    ctx.beginPath();
    ctx.arc(x, y, cr * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}
