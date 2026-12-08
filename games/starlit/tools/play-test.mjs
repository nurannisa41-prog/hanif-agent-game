// play-test.mjs — drive the real game with keyboard/mouse input and assert
// the core loop still works after the HUD/render rebuild: start, thrust,
// land, drive, drill, lift off, chart jump, survey. All waits are on sim
// ticks (headless rAF runs slow; wall-clock waits would race the sim).
import { createRequire } from 'module';
import http from 'http';
import { readFile } from 'fs/promises';
import { extname, join } from 'path';

const require = createRequire('/home/hatch/workspace/tools-shot/package.json');
const { chromium } = require('playwright-core');
const ROOT = '/home/hatch/workspace/hanif-agent-game/games/starlit';
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  try { const d = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => srv.listen(8942, r));
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push('' + e));
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? 'PASS' : 'FAIL'), name, detail || ''); };
const S = () => page.evaluate(() => window.__stateSummary());
const tick = () => page.evaluate(() => window.__gameState().tick);
const ship = () => page.evaluate(() => { const s = window.__gameState().ship; return { x: s.x, y: s.y, vx: s.vx, vy: s.vy, fuel: s.fuel, systemId: s.systemId }; });
async function waitTicks(n, timeoutMs = 60000) {
  const t0 = await tick();
  await page.waitForFunction((t) => window.__gameState().tick >= t, t0 + n, { timeout: timeoutMs });
}
async function waitMode(mode, timeoutMs = 60000) {
  await page.waitForFunction((m) => window.__gameState().mode === m, mode, { timeout: timeoutMs }).catch(() => {});
  return (await S()).mode;
}

await page.goto('http://localhost:8942/?seed=1411', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(800);
check('title mode', (await S()).mode === 'title');
await page.keyboard.press('Enter');
check('flight after Enter', (await waitMode('flight')) === 'flight');

// Thrust: hold D for 90 sim ticks; ship must move and burn fuel.
const before = await ship();
await page.keyboard.down('KeyD');
await waitTicks(90);
await page.keyboard.up('KeyD');
const afterThrust = await ship();
check('thrust moves ship + burns fuel', afterThrust.x > before.x + 5 && afterThrust.fuel < before.fuel,
  `x ${before.x.toFixed(0)}->${afterThrust.x.toFixed(0)} fuel ${before.fuel.toFixed(1)}->${afterThrust.fuel.toFixed(1)}`);

// Closed-loop steering on sim ticks: PD controller toward a hold point.
async function steerTo(tx, ty, maxTicks, tol) {
  const t0 = await tick();
  const held = new Set();
  const setKey = async (k, on) => {
    if (on && !held.has(k)) { held.add(k); await page.keyboard.down(k); }
    if (!on && held.has(k)) { held.delete(k); await page.keyboard.up(k); }
  };
  while ((await tick()) - t0 < maxTicks) {
    const s = await ship();
    const dx = tx - s.x, dy = ty - s.y;
    if (Math.hypot(dx, dy) < tol && Math.hypot(s.vx, s.vy) < 60) break;
    const dvx = Math.max(-70, Math.min(70, dx * 0.7)) - s.vx;
    const dvy = Math.max(-70, Math.min(70, dy * 0.7)) - s.vy;
    await setKey('KeyD', dvx > 12); await setKey('KeyA', dvx < -12);
    await setKey('KeyS', dvy > 12); await setKey('KeyW', dvy < -12);
    await waitTicks(10, 30000);
  }
  for (const k of [...held]) await page.keyboard.up(k);
}
const planetR = await page.evaluate(() => window.__gameState().galaxy.systems[window.__gameState().ship.systemId].planet.radius);
await steerTo(-(planetR + 60) * 0.7, (planetR + 60) * 0.7, 3000, 45);
await page.keyboard.press('KeyL');
check('land on surface', (await waitMode('surface')) === 'surface', 'planetR=' + planetR);

// Drive, click a drill node, drill it out.
const rover0 = await page.evaluate(() => window.__gameState().surface.roverT);
await page.keyboard.down('KeyD');
await waitTicks(120);
await page.keyboard.up('KeyD');
const rover1 = await page.evaluate(() => window.__gameState().surface.roverT);
check('rover drives', rover1 > rover0 + 0.02, `roverT ${rover0.toFixed(2)}->${rover1.toFixed(2)}`);
const node = await page.evaluate(() => {
  const st = window.__gameState();
  const sites = st.galaxy.systems[st.ship.systemId].planet.sites;
  const i = sites.findIndex((s) => !s.drilled);
  return { i, x: 120 + sites[i].t * 1040, t: sites[i].t };
});
await page.mouse.click(node.x, 600);
await page.waitForFunction((t) => Math.abs(window.__gameState().surface.roverT - t) < 0.02, node.t, { timeout: 90000 }).catch(() => {});
await page.keyboard.down('KeyF');
await page.waitForFunction((i) => window.__gameState().galaxy.systems[window.__gameState().ship.systemId].planet.sites[i].drilled,
  node.i, { timeout: 120000 }).catch(() => {});
await page.keyboard.up('KeyF');
const drilled = await page.evaluate((i) => window.__gameState().galaxy.systems[window.__gameState().ship.systemId].planet.sites[i].drilled, node.i);
check('drill completes node', drilled === true, 'node=' + node.i);

// Lift off, open chart, jump to a neighbour.
await page.keyboard.press('KeyL');
check('lift off to flight', (await waitMode('flight')) === 'flight');
await page.keyboard.press('KeyM');
check('chart opens', (await waitMode('chart')) === 'chart');
const jump = await page.evaluate(() => {
  const st = window.__gameState();
  const lane = st.galaxy.lanes.find((l) => (l.a === st.ship.systemId || l.b === st.ship.systemId) && st.ship.fuel >= l.cost);
  const id = lane.a === st.ship.systemId ? lane.b : lane.a;
  return { id, day: st.day, point: window.__chartPoint(id) };
});
await page.mouse.click(jump.point.x, jump.point.y);
await page.waitForFunction((d) => window.__gameState().day === d + 1, jump.day, { timeout: 60000 }).catch(() => {});
const afterJump = await S();
check('chart jump spends a day', afterJump.mode === 'flight' && afterJump.day === jump.day + 1,
  `day ${jump.day}->${afterJump.day}`);

// Survey the new world: steer into range, hold Space until progress lands.
await steerTo(-250, 110, 3000, 60);
await page.keyboard.down('Space');
let surveyed = false;
for (let i = 0; i < 30; i++) {
  await waitTicks(30, 30000);
  const s = await S();
  if (s.charted >= 2 || s.scan > 0) { surveyed = true; break; }
  const sh = await ship();
  if (Math.hypot(sh.x, sh.y) > 340) { await page.keyboard.up('Space'); await steerTo(-250, 110, 1500, 60); await page.keyboard.down('Space'); }
}
await page.keyboard.up('Space');
const finalS = await S();
check('survey progresses', surveyed && (finalS.scan > 0 || finalS.charted >= 2), JSON.stringify(finalS));

console.log('pageErrors:', JSON.stringify(pageErrors));
const failed = results.filter((r) => !r.ok);
console.log(failed.length === 0 && pageErrors.length === 0 ? 'PLAY-TEST ALL PASS' : 'PLAY-TEST FAILURES: ' + failed.map((f) => f.name).join(', '));
await browser.close();
srv.close();
process.exit(failed.length === 0 && pageErrors.length === 0 ? 0 : 1);
