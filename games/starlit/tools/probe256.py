#!/usr/bin/env python3
"""Probe the fix2 tiles at true 256x160: generate 256 tiles + grid from the
1280 captures, then gate ink heights, cover text groups, planet scale,
chart badge overlaps, ticker completeness, keycap margins, dedupe asserts
and the monotonic staging numbers. Prints PASS/FAIL per gate; exit 1 on
any failure."""
import json
import sys
from PIL import Image

D = '/home/hatch/workspace/bounty-loop/audit-portfolio-starlit/fix2'
NAMES = ['cover', 'chart', 'surface', 'end']
tiles = {}
for n in NAMES:
    full = Image.open(f'{D}/candidate-{n}-STARLIT-fix2-1280.png').convert('RGB')
    small = full.resize((256, 160), Image.LANCZOS)
    small.save(f'{D}/candidate-{n}-STARLIT-fix2-256.png')
    tiles[n] = small
grid = Image.new('RGB', (512, 320))
grid.paste(tiles['cover'], (0, 0)); grid.paste(tiles['chart'], (256, 0))
grid.paste(tiles['surface'], (0, 160)); grid.paste(tiles['end'], (256, 160))
grid.save(f'{D}/candidate-grid256-STARLIT-fix2.png')

data = json.load(open(f'{D}/summaries.json'))
summaries = data['summaries']
failures = []

def gate(label, ok, detail=''):
    print(f'{label:44s} {"PASS" if ok else "FAIL"}  {detail}')
    if not ok:
        failures.append(label)

def mask_rows(img, box, pred, min_px=3):
    """Ink height = span of rows in box with >= min_px pixels matching pred."""
    x0, y0, x1, y1 = box
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(img.width, x1), min(img.height, y1)
    rows = []
    for y in range(y0, y1):
        n = sum(1 for x in range(x0, x1) if pred(img.getpixel((x, y))))
        if n >= min_px:
            rows.append(y)
    return (rows[-1] - rows[0] + 1) if rows else 0

def count_px(img, box, pred):
    x0, y0, x1, y1 = box
    return sum(1 for y in range(y0, y1) for x in range(x0, x1) if pred(img.getpixel((x, y))))

cyan = lambda p: p[2] > 170 and p[1] > 150 and p[0] < 130
amber = lambda p: p[0] > 190 and 110 < p[1] < 210 and p[2] < 110
gold = lambda p: p[0] > 200 and p[1] > 170 and p[2] < 130
white = lambda p: p[0] > 200 and p[1] > 205 and p[2] > 210
bright = lambda p: max(p) > 185 and (max(p) - min(p)) > 40
ochre = lambda p: p[0] > 135 and p[1] > 85 and p[2] < 170 and p[0] - p[2] > 35 and p[0] > p[1]
light = lambda p: max(p) > 165

print('== ink heights @256 (gate >= 7px) ==')
checks = [
    ('cover band DAY numeral', 'cover', (92, 2, 155, 34), cyan),
    ('cover band FUEL numeral', 'cover', (155, 2, 205, 34), amber),
    ('cover where-line planet name', 'cover', (8, 16, 120, 26), cyan),
    ('cover SURVEY 73% numeral', 'cover', (100, 38, 175, 60), cyan),
    ('chart 9/16 numeral', 'chart', (55, 38, 105, 60), cyan),
    ('chart pill FINDS numeral', 'chart', (170, 38, 215, 60), gold),
    ('chart ticker text', 'chart', (155, 114, 245, 132), white),
    ('chart keycap glyph', 'chart', (12, 138, 70, 158), white),
    ('surface banner', 'surface', (55, 38, 205, 60), gold),
    ('surface STORM numeral', 'surface', (80, 60, 120, 82), amber),
    ('surface BATT numeral', 'surface', (140, 60, 175, 82), cyan),
    ('surface pill FINDS numeral', 'surface', (185, 60, 218, 82), gold),
    ('surface ticker text', 'surface', (170, 114, 245, 132), white),
    ('surface keycap glyph', 'surface', (12, 138, 70, 158), white),
    ('end banner line 1', 'end', (60, 38, 196, 52), gold),
    ('end banner line 2', 'end', (55, 50, 200, 68), white),
    ('end ledger CHARTED numeral', 'end', (15, 134, 70, 156), cyan),
    ('end ledger RELICS numeral', 'end', (80, 134, 130, 156), gold),
    ('end ledger FUEL numeral', 'end', (215, 134, 250, 156), amber),
]
for label, tile, box, pred in checks:
    h = mask_rows(tiles[tile], box, pred)
    gate(label, h >= 7, f'ink={h}px')

print()
print('== cover: 2 text groups + dominant disc ==')
cov = tiles['cover']
# Old caption zone (below the disc, mid-frame): white text pixels must be ~0.
n = count_px(cov, (30, 92, 226, 160), white)
gate('cover caption zone white px ~0', n < 40, f'white={n}')
for label, box in {
    'bottom-left': (0, 118, 78, 160),
    'bottom-right': (226, 118, 256, 160),
    'mid-right': (226, 60, 256, 118),
}.items():
    n = count_px(cov, box, bright)
    gate(f'cover forbidden zone {label}', n < 60, f'bright={n}')
# Disc height: ochre rows span (disc body, excluding the storm oval shadow).
rows = [y for y in range(55, 160) if sum(1 for x in range(100, 256) if ochre(cov.getpixel((x, y)))) >= 8]
disc_h = (rows[-1] - rows[0] + 1) if rows else 0
gate('cover gas-giant disc height >= 64px', disc_h >= 64, f'disc={disc_h}px')
pts = [(x, y) for y in range(55, 150) for x in range(100, 256) if cyan(cov.getpixel((x, y)))]
if pts:
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    print(f'   survey ring extent: {max(xs)-min(xs)+1}px x {max(ys)-min(ys)+1}px @256')

print()
print('== chart: badge/chip overlaps + ? glyphs ==')
layout = summaries['chart'].get('chartLayout') or {}
badges = layout.get('badges', [])
chips = layout.get('chips', [])
nodes = layout.get('nodes', [])
def overlap(a, b, pad):
    return a['x'] - pad < b['x'] + b['w'] and a['x'] + a['w'] + pad > b['x'] and \
        a['y'] - pad < b['y'] + b['h'] and a['y'] + a['h'] + pad > b['y']
gate('chart layout exported', bool(badges and chips), f'{len(badges)} badges, {len(chips)} chips')
bad = [(i, j) for i, b in enumerate(badges) for j, c in enumerate(chips) if overlap(b, c, 30)]
gate('badge-chip overlaps (30px air) = 0', not bad, f'violations={bad}')
bad = [(i, j) for i in range(len(badges)) for j in range(i + 1, len(badges)) if overlap(badges[i], badges[j], 30)]
gate('badge-badge overlaps (30px air) = 0', not bad, f'violations={bad}')
bad = [(i, j) for i, c in enumerate(chips) for j in range(i + 1, len(chips)) if overlap(c, chips[j], 0)]
gate('chip-chip overlaps = 0', not bad, f'violations={bad}')
def badge_node_clear(b, nd):
    cx = max(b['x'], min(b['x'] + b['w'], nd['x'] + nd['w'] / 2))
    cy = max(b['y'], min(b['y'] + b['h'], nd['y'] + nd['h'] / 2))
    import math
    return math.hypot(nd['x'] + nd['w'] / 2 - cx, nd['y'] + nd['h'] / 2 - cy) >= 34
bad = [(i, j) for i, b in enumerate(badges) for j, nd in enumerate(nodes) if not badge_node_clear(b, nd)]
gate('badge-node clearance >= 34px', not bad, f'violations={bad}')
# Badge numeral ink from layout rects (scaled 0.2).
for i, b in enumerate(badges):
    box = (int(b['x'] * 0.2), int(b['y'] * 0.2), int((b['x'] + b['w']) * 0.2), int((b['y'] + b['h']) * 0.2))
    h = max(mask_rows(tiles['chart'], box, amber), mask_rows(tiles['chart'], box, cyan))
    gate(f'chart lane numeral -{b["cost"]} ink', h >= 7, f'ink={h}px')
# ? glyph ink: every uncharted node must carry a >=7px light glyph span.
uncharted = [nd for nd in nodes if nd.get('uncharted')]
spans = []
for nd in uncharted:
    box = (int(nd['x'] * 0.2), int(nd['y'] * 0.2), int((nd['x'] + nd['w']) * 0.2), int((nd['y'] + nd['h']) * 0.2))
    spans.append(mask_rows(tiles['chart'], box, light, min_px=2))
gate('uncharted ? glyphs all >= 7px ink', bool(spans) and min(spans) >= 7,
     f'{len(spans)} nodes, spans={spans}')

print()
print('== ticker completeness + keycap margins ==')
for name in ['chart', 'surface']:
    t = summaries[name].get('tickerText') or ''
    gate(f'{name} ticker has no ellipsis', '…' not in t and '...' not in t, f'"{t}"')
    rects = summaries[name].get('hudRects') or {}
    kr = rects.get('keycaps') or {}
    ok = kr and kr['x'] >= 50 and (800 - (kr['y'] + kr['h'])) >= 50
    gate(f'{name} keycap margins >= 50px@1280 (10px@256)', bool(ok),
         f"x={kr.get('x')} bottom={800 - (kr.get('y', 0) + kr.get('h', 0)) if kr else '?'}")
    n = count_px(tiles[name], (0, 130, 10, 160), bright)
    gate(f'{name} left-edge bright px ~0', n < 30, f'bright={n}')
    tr = rects.get('ticker') or {}
    if name == 'surface':
        gate('surface ticker clears rover (x>=760)', tr.get('x', 0) >= 760, f"x={tr.get('x', 0):.0f}")

print()
print('== dedupe asserts ==')
gate('surface banner has no fraction', summaries['surface'].get('banner') == 'RELIC RECOVERED',
     f"banner={summaries['surface'].get('banner')!r}")
gate('end band fraction hidden (ledger owns 4/4)', summaries['end'].get('relicFractionShown') is False)
gate('surface fraction shown once (band)', summaries['surface'].get('relicFractionShown') is True)

print()
print('== monotonic staging asserts ==')
order = NAMES
for key in ['day', 'relics', 'charted', 'finds', 'data']:
    vals = [summaries[n][key] for n in order]
    strict = all(vals[i] < vals[i + 1] for i in range(3))
    gate(f'{key} strictly rising', strict, str(vals))
gate('cover planet is uncharted gas >= 102',
     summaries['cover']['planetKind'] == 'gas' and summaries['cover']['planetRadius'] >= 102
     and not summaries['cover']['planetCharted'],
     f"{summaries['cover']['planetKind']}{summaries['cover']['planetRadius']}")
gate('cover scan 72-74', 72 <= summaries['cover']['scan'] <= 74, str(summaries['cover']['scan']))
gate('surface storm 48 / batt 70', summaries['surface']['storm'] == 48 and summaries['surface']['battery'] == 70,
     f"{summaries['surface']['storm']}/{summaries['surface']['battery']}")
gate('pageErrors empty', data['pageErrors'] == [], str(data['pageErrors']))

print()
print('PROBE RESULT:', 'ALL PASS' if not failures else f'{len(failures)} FAILURES: {failures}')
sys.exit(1 if failures else 0)
