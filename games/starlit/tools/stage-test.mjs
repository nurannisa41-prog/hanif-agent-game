// stage-test.mjs — dry-run the portfolio staging in Node (no DOM) to pick a
// seed whose expedition fits the tile day budgets, and to assert the
// monotonic progression before any screenshot is taken.
import { newExpedition } from '../src/state.js';
import { stagePortfolio, summarize } from '../src/shots.js';

const seeds = [20261205, ...Array.from({ length: 60 }, (_, i) => 1000 + i * 137)];
for (const seed of seeds) {
  const tiles = {};
  let ok = true;
  for (const name of ['cover', 'chart', 'surface', 'end']) {
    const state = newExpedition(seed);
    stagePortfolio(state, name);
    tiles[name] = summarize(state);
  }
  const t = tiles;
  const checks = [
    t.cover.day === 8 && t.cover.relics === 1 && t.cover.charted === 5 && t.cover.scan >= 72 && t.cover.scan <= 74,
    t.cover.planetKind === 'gas' && t.cover.planetRadius >= 102 && !t.cover.planetCharted,
    t.chart.day === 12 && t.chart.relics === 2 && t.chart.charted === 9,
    t.surface.day === 16 && t.surface.relics === 3 && t.surface.mode === 'surface' && t.surface.banner === 'RELIC RECOVERED',
    t.end.day === 20 && t.end.relics === 4 && t.end.charted === 15 && t.end.coreCharted,
    t.cover.finds < t.chart.finds && t.chart.finds < t.surface.finds && t.surface.finds < t.end.finds,
    t.cover.data < t.chart.data && t.chart.data < t.surface.data && t.surface.data <= t.end.data,
  ];
  ok = checks.every(Boolean);
  console.log(seed, ok ? 'OK  ' : 'no  ',
    'cover d' + t.cover.day + ' r' + t.cover.relics + ' c' + t.cover.charted + ' scan' + t.cover.scan + ' f' + t.cover.finds + ' data' + t.cover.data + ' ' + t.cover.planetKind + t.cover.planetRadius + ' ship(' + t.cover.ship.x + ',' + t.cover.ship.y + ')',
    '| chart d' + t.chart.day + ' r' + t.chart.relics + ' c' + t.chart.charted + ' f' + t.chart.finds + ' data' + t.chart.data,
    '| surf d' + t.surface.day + ' r' + t.surface.relics + ' c' + t.surface.charted + ' f' + t.surface.finds + ' data' + t.surface.data + ' storm' + t.surface.storm,
    '| end d' + t.end.day + ' r' + t.end.relics + ' c' + t.end.charted + ' f' + t.end.finds + ' data' + t.end.data + ' jumps' + t.end.jumps + ' fuel' + t.end.fuel);
  if (ok) { console.log('PICKED SEED', seed); break; }
}
