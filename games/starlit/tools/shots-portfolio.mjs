// shots-portfolio.mjs — capture the four portfolio tiles from the staged
// monotonic expedition (seed 1411, picked by tools/stage-test.mjs).
// Canvas pixels are read back exactly (1280x800) via toDataURL, so no
// display scaling or portfolio header bar can contaminate the frames.
import { createRequire } from 'module';
import http from 'http';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { extname, join } from 'path';

const require = createRequire('/home/hatch/workspace/tools-shot/package.json');
const { chromium } = require('playwright-core');

const ROOT = '/home/hatch/workspace/hanif-agent-game/games/starlit';
const OUT = '/home/hatch/workspace/bounty-loop/audit-portfolio-starlit/fix2';
const SEED = 1411;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.svg': 'image/svg+xml' };

const srv = http.createServer(async (req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  try {
    const d = await readFile(join(ROOT, p));
    res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
    res.end(d);
  } catch { res.writeHead(404); res.end('nf'); }
});
await new Promise((r) => srv.listen(8941, r));
await mkdir(OUT, { recursive: true });

const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const browser = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push('' + e));
page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });

const summaries = {};
for (const name of ['cover', 'chart', 'surface', 'end']) {
  await page.goto('http://localhost:8941/?seed=' + SEED + '&pshot=' + name, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const { png, jpg, summary, chartLayout, hudRects } = await page.evaluate(() => {
    const c = document.querySelector('canvas#game');
    return {
      png: c.toDataURL('image/png'),
      jpg: c.toDataURL('image/jpeg', 0.92),
      summary: window.__stateSummary(),
      chartLayout: window.__chartLayout(),
      hudRects: window.__hudRects(),
    };
  });
  summary.chartLayout = chartLayout;
  summary.hudRects = hudRects;
  await writeFile(join(OUT, 'candidate-' + name + '-STARLIT-fix2-1280.png'), Buffer.from(png.split(',')[1], 'base64'));
  await writeFile(join(OUT, 'candidate-' + name + '-STARLIT-fix2-1280.jpg'), Buffer.from(jpg.split(',')[1], 'base64'));
  summaries[name] = summary;
  console.log(name, JSON.stringify(summary));
}
await writeFile(join(OUT, 'summaries.json'), JSON.stringify({ seed: SEED, summaries, pageErrors }, null, 2));
console.log('pageErrors:', JSON.stringify(pageErrors));
await browser.close();
srv.close();
