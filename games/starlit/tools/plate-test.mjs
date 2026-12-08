// plate-test.mjs — fix3 plate liveness: fresh game, chart-jump (fuel delta
// must appear on the plate), survey the new world (first find: FINDS 1),
// then screenshot the chart plate carrying both live tokens.
import { createRequire } from 'module';
import http from 'http';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { extname, join } from 'path';

const require = createRequire('/home/hatch/workspace/tools-shot/package.json');
const { chromium } = require('playwright-core');
const ROOT = '/home/hatch/workspace/hanif-agent-game/games/starlit';
const OUT = '/home/hatch/workspace/bounty-loop/audit-portfolio-starlit/fix3';
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  try { const d = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(d); }
  catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => srv.listen(8944, r));
await mkdir(OUT, { recursive: true });
const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push('' + e));
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log((ok ? 'PASS' : 'FAIL'), name, detail || ''); };
const S = () => page.evaluate(() => window.__stateSummary());
const PL = () => page.evaluate(() => window.__hudRects().plateLines);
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
async function shot(file) {
  const png = await page.evaluate(() => document.querySelector('canvas#game').toDataURL('image/png'));
  await writeFile(join(OUT, file), Buffer.from(png.split(',')[1], 'base64'));
}

await page.goto('http://localhost:8944/?seed=1411', { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(800);
check('game starts at title', (await S()).mode === 'title');
await page.keyboard.press('Enter');
check('flight after Enter', (await waitMode('flight')) === 'flight');
const pl0 = await PL();
check('plate pre-jump: no fuel token yet', pl0.fuel === null && pl0.finds === 0, JSON.stringify(pl0));

// Chart-jump to a neighbour: the fuel delta must land on the plate.
await page.keyboard.press('KeyM');
check('chart opens', (await waitMode('chart')) === 'chart');
const jump = await page.evaluate(() => {
  const st = window.__gameState();
  const lane = st.galaxy.lanes.find((l) => (l.a === st.ship.systemId || l.b === st.ship.systemId) && st.ship.fuel >= l.cost);
  const id = lane.a === st.ship.systemId ? lane.b : lane.a;
  return { id, cost: lane.cost, day: st.day, point: window.__chartPoint(id) };
});
await page.mouse.click(jump.point.x, jump.point.y);
await page.waitForFunction((d) => window.__gameState().day === d + 1, jump.day, { timeout: 60000 }).catch(() => {});
const pl1 = await PL();
// Right after the jump the jump entry is the newest log line, so the
// delta folds into the find token ("JUMP −9 FUEL"); either form proves
// the plate carries the live fuel delta with its unit.
check('plate fuel delta after jump',
  pl1.fuel === '−' + jump.cost + ' FUEL' || pl1.find === 'JUMP −' + jump.cost + ' FUEL',
  JSON.stringify(pl1));

// Survey the new world until the first find banks.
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
await steerTo(-250, 110, 3000, 60);
await page.keyboard.down('Space');
let found = false;
for (let i = 0; i < 40; i++) {
  await waitTicks(30, 30000);
  const s = await S();
  if (s.finds >= 1) { found = true; break; }
  const sh = await ship();
  if (Math.hypot(sh.x, sh.y) > 340) { await page.keyboard.up('Space'); await steerTo(-250, 110, 1500, 60); await page.keyboard.down('Space'); }
}
await page.keyboard.up('Space');
check('first find banks', found, JSON.stringify(await S()));

// Back to chart: plate must show FINDS 1, the find token, and the fuel delta.
await page.keyboard.press('KeyM');
check('chart reopens', (await waitMode('chart')) === 'chart');
await waitTicks(30);
const pl2 = await PL();
check('plate after first find: FINDS 1', pl2.finds === 1, JSON.stringify(pl2));
check('plate find token is the survey', /^SURVEYED/.test(pl2.find || ''), pl2.find);
check('plate fuel delta persists', pl2.fuel === '−' + jump.cost + ' FUEL', pl2.fuel);
await shot('playtest-first-find.png');

console.log('pageErrors:', JSON.stringify(pageErrors));
const failed = results.filter((r) => !r.ok);
console.log(failed.length === 0 && pageErrors.length === 0 ? 'PLATE-TEST ALL PASS' : 'PLATE-TEST FAILURES: ' + failed.map((f) => f.name).join(', '));
await browser.close();
srv.close();
process.exit(failed.length === 0 && pageErrors.length === 0 ? 0 : 1);
