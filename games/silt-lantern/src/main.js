// THE SILT LANTERN — renderer and interaction.
//
// The engine resolves every interaction fully before this file animates
// anything: a click walks Nia to the hotspot's stand point, then the
// resolved action lands in one render. Screenshot staging (?shot=name)
// plays the shot's action list through the same engine and freezes the
// last action's feedback bundle, so stills and play can never diverge.

import {
  HOTSPOTS,
  ITEMS,
  OPENING_LINE,
  PAR_ACTIONS,
  SECRET_BELL_POP,
  SCENE_TITLES,
  SLOT_ORDER,
  finaleForkFor,
  flameGlyphSvg,
  iconSvg,
  itemTag,
  journalCount,
  medalFor,
  misoSvg,
  niaSvg,
  objectiveFor,
  parFor,
  replayHintFor,
  sceneSvg,
  tideFor,
} from './scenes.js';
import {
  applyAction,
  cloneState,
  createState,
  resolveClick,
  resolveUse,
  undo,
} from './engine.js';
import { cloneRain, createRain, rainAdvance, rainFrame, rainNext } from './rain.js';
import { SHOTS } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shot = shotName ? SHOTS[shotName] : null;
const probeMode = params.has('probe');

const el = {
  stage: document.getElementById('stage'),
  scene: document.getElementById('scene'),
  rain: document.getElementById('rain'),
  fx: document.getElementById('fx'),
  nia: document.getElementById('nia'),
  miso: document.getElementById('miso'),
  hotspots: document.getElementById('hotspots'),
  tidePips: document.getElementById('tide-pips'),
  tideNum: document.getElementById('tide-num'),
  journalNum: document.getElementById('journal-num'),
  journalBadge: document.getElementById('journal-badge'),
  actionsNum: document.getElementById('actions-num'),
  titleHeader: document.getElementById('title-header'),
  finaleFork: document.getElementById('finale-fork'),
  medal: document.getElementById('medal'),
  routeBadge: document.getElementById('route-badge'),
  replayHint: document.getElementById('replay-hint'),
  objective: document.getElementById('objective'),
  undo: document.getElementById('undo'),
  reset: document.getElementById('reset'),
  banner: document.getElementById('banner'),
  cursorPill: document.getElementById('cursor-pill'),
  speaker: document.getElementById('speaker'),
  dialogueText: document.getElementById('dialogue-text'),
  replies: document.getElementById('replies'),
  slots: document.getElementById('slots'),
  probeOut: document.getElementById('probe-out'),
};

let state = createState(1);
let fx = { pop: null, journalBadge: false, banner: null, pose: 'stand', glowItem: null };
let resetArmed = false;
let walking = false;

// ------------------------------------------------------------ fx art

// Starburst with seeded sparkle dots: the same seed draws the same burst
// in every run, so the frozen feedback frame is reproducible. Dots are
// rejected when they would land on a text-bearing rect (pill, pop, chip):
// the burst is decoration and must never touch the words.
function buildBurst(seed, blockers) {
  const rs = createRain(seed);
  const bx = fx.pop.burstX;
  const by = fx.pop.burstY;
  let points = '';
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const r = i % 2 === 0 ? 46 : 21;
    points += `${(100 + Math.cos(angle) * r).toFixed(1)},${(100 + Math.sin(angle) * r).toFixed(1)} `;
  }
  const ink = [{ name: 'burst-star', x: bx - 46, y: by - 46, w: 92, h: 92 }];
  let dots = '';
  let kept = 0;
  for (let i = 0; i < 60 && kept < 14; i++) {
    const angle = rainNext(rs) * Math.PI * 2;
    const dist = 54 + rainNext(rs) * 34;
    const r = 2.4 + rainNext(rs) * 3;
    const cx = bx + Math.cos(angle) * dist;
    const cy = by + Math.sin(angle) * dist;
    const rect = { x: cx - r, y: cy - r, w: r * 2, h: r * 2 };
    const blocked = blockers.some((b) => rect.x < b.x + b.w + 3 && rect.x + rect.w > b.x - 3
      && rect.y < b.y + b.h + 3 && rect.y + rect.h > b.y - 3);
    if (blocked) continue;
    kept += 1;
    dots += `<circle cx="${(100 + Math.cos(angle) * dist).toFixed(1)}" cy="${(100 + Math.sin(angle) * dist).toFixed(1)}" r="${r.toFixed(1)}" fill="#FFE9A8"/>`;
    ink.push({ name: 'burst-dot', x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.w), h: Math.round(rect.h) });
  }
  const svg = `<svg class="fx-svg" width="200" height="200" viewBox="0 0 200 200" style="left:${bx}px;top:${by}px">
    <polygon points="${points.trim()}" fill="#FFC94D" opacity="0.92"/>
    <polygon points="${points.trim()}" fill="none" stroke="#FFE9A8" stroke-width="3" transform="scale(0.72) translate(39 39)"/>
    ${dots}
  </svg>`;
  return { svg, ink };
}

function flashSvg() {
  const f = fx.pop.flash;
  const size = f.r * 2 + 24;
  return `<svg class="fx-svg" data-probe="flash" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="left:${f.x}px;top:${f.y}px">
    <circle cx="${size / 2}" cy="${size / 2}" r="${f.r}" fill="none" stroke="#FFC94D" stroke-width="7" opacity="0.9"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${f.r - 13}" fill="none" stroke="#FFE9A8" stroke-width="3" opacity="0.7"/>
  </svg>`;
}

function renderFx() {
  fx.burstInk = [];
  if (!fx.pop) {
    el.fx.innerHTML = '';
    return;
  }
  // Pass one: flash ring and pop, so their rects exist to filter against.
  el.fx.innerHTML = `${flashSvg()}
    <div id="pop" data-probe="pop" style="left:${fx.pop.x}px;top:${fx.pop.y}px">${fx.pop.text}</div>`;
  // Pass two: the burst, with dots rejected off every text-bearing rect.
  const stageRect = el.stage.getBoundingClientRect();
  const scale = stageRect.width / 1280 || 1;
  const blockers = [];
  for (const node of el.stage.querySelectorAll('[data-probe]')) {
    if (node.hidden || node.dataset.probe === 'flash') continue;
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      blockers.push({
        x: (r.left - stageRect.left) / scale,
        y: (r.top - stageRect.top) / scale,
        w: r.width / scale,
        h: r.height / scale,
      });
    }
  }
  const burst = buildBurst(7, blockers);
  el.fx.innerHTML += burst.svg;
  fx.burstInk = burst.ink;
}

// ------------------------------------------------------------ rain

function drawRain(streaks) {
  const ctx = el.rain.getContext('2d');
  ctx.clearRect(0, 0, 1280, 800);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const s of streaks) {
    ctx.strokeStyle = `rgba(190,220,230,${s.alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.slant, s.y + s.len);
    ctx.stroke();
  }
}

// ------------------------------------------------------------ render

function renderHotspots() {
  const list = HOTSPOTS[state.scene] || [];
  el.hotspots.innerHTML = list.map((h) => {
    if (h.nav) {
      const chev = h.navBack ? '‹' : '›';
      // The yard's gate nav is a passage, not a puzzle: a chevron badge
      // keeps the exit discoverable without a second dark disc competing
      // with the lantern at thumbnail scale. Back-navs stay labeled.
      if (h.compactNav) {
        return `<button type="button" class="nav-mini" data-probe="nav:${h.id}" data-hotspot="${h.id}" style="left:${h.x}px;top:${h.y}px" aria-label="${h.label(state)}" title="${h.label(state)}"><span class="chev">${chev}</span></button>`;
      }
      const words = h.label(state).split(' ');
      const lines = words.length > 1 ? `${words[0]}<br>${words.slice(1).join(' ')}` : words[0];
      return `<button type="button" class="nav" data-probe="nav:${h.id}" data-hotspot="${h.id}" style="left:${h.x}px;top:${h.y}px" aria-label="${h.label(state)}">${lines}<span class="chev">${chev}</span></button>`;
    }
    if (h.quiet && h.quiet(state)) {
      return `<button type="button" class="marker" data-probe="marker:${h.id}" data-hotspot="${h.id}" style="left:${h.x}px;top:${h.y}px" aria-label="${h.label(state)}">${iconSvg(h.icon, 16)}</button>`;
    }
    const px = h.pillX !== undefined ? h.pillX : h.x;
    const py = h.pillY !== undefined ? h.pillY : h.y;
    // Compact form: short labeled badge, no state tag — the hotspot
    // stays named for the frame-1 criteria while the scene breathes.
    if (h.compact && h.compact(state)) {
      return `<button type="button" class="pill pill-mini" data-probe="pill:${h.id}" data-hotspot="${h.id}" style="left:${px}px;top:${py}px">${iconSvg(h.icon, 16)}<span>${h.label(state)}</span></button>`;
    }
    const tag = h.tag ? h.tag(state) : null;
    const tagHtml = tag ? `<span class="tag tag-${tag.kind}">${tag.text}</span>` : '';
    return `<button type="button" class="pill" data-probe="pill:${h.id}" data-hotspot="${h.id}" style="left:${px}px;top:${py}px">${iconSvg(h.icon)}<span>${h.label(state)}</span>${tagHtml}</button>`;
  }).join('');
  for (const btn of el.hotspots.querySelectorAll('[data-hotspot]')) {
    btn.addEventListener('click', () => onHotspot(btn.dataset.hotspot));
  }
}

function renderInventory() {
  el.slots.innerHTML = SLOT_ORDER.map((itemId, i) => {
    const held = !!state.items[itemId];
    const item = ITEMS[itemId];
    const tag = held ? itemTag(state, itemId) : null;
    const classes = ['slot', held ? 'filled' : '', state.selected === itemId ? 'selected' : '', fx.glowItem === itemId ? 'glow' : ''].join(' ');
    // The selected item wears the same four-point glint star as the
    // unlit lantern's moon rim, so the eye links keeper -> flask ->
    // lantern in one glance at thumbnail scale.
    const gleam = state.selected === itemId
      ? '<svg class="slot-gleam" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z" fill="#FFE9A8"/></svg>'
      : '';
    const inner = held
      ? `${iconSvg(item.icon, 42)}<span class="slot-label">${item.label}</span>${tag ? `<span class="slot-tag">${tag}</span>` : ''}${gleam}`
      : '';
    return `<button type="button" class="${classes}" data-slot="${itemId}" data-probe="slot:${itemId}" ${held ? '' : 'disabled'} aria-label="${held ? item.name : `Empty slot ${i + 1}`}">${inner}</button>`;
  }).join('');
  for (const btn of el.slots.querySelectorAll('[data-slot]')) {
    btn.addEventListener('click', () => onSlot(btn.dataset.slot));
  }
  // The selected slot's gleam star plus the cursor pill name the
  // held item; no duplicate selected-item pill floats over the dock.
}

// The cursor pill names the verb the selected item is about to perform,
// anchored above the hotspot it would act on.
function renderCursorPill() {
  if (!state.selected) {
    el.cursorPill.hidden = true;
    return;
  }
  const list = HOTSPOTS[state.scene] || [];
  let target = null;
  for (const h of list) {
    if (h.nav) continue;
    const resolved = resolveUse(state, h.id, state.selected);
    if (resolved.actionId) { target = h; break; }
  }
  if (!target) {
    el.cursorPill.hidden = true;
    return;
  }
  el.cursorPill.innerHTML = `${iconSvg(ITEMS[state.selected].icon, 18)}<span>Use ${ITEMS[state.selected].name} →</span>`;
  // Clamp the pill centre so the gold pill always keeps an 8px safe
  // margin inside the stage, whatever hotspot it anchors to. The
  // vertical anchor sits below the HUD chip row (which now carries
  // the ACTIONS telemetry chip) so the verb pill never collides
  // with a counter.
  const pillX = Math.min(1140, Math.max(140, target.x - 190));
  const pillY = Math.min(760, Math.max(120, target.y - 70));
  el.cursorPill.style.left = `${pillX}px`;
  el.cursorPill.style.top = `${pillY}px`;
  el.cursorPill.hidden = false;
}

function renderDialogue() {
  const d = state.dialogue || OPENING_LINE;
  el.speaker.textContent = d.speaker;
  el.speaker.className = d.speaker === 'MISO' ? 'miso' : '';
  el.dialogueText.textContent = d.text;
  el.replies.innerHTML = (d.replies || []).map((r, i) =>
    `<button type="button" class="reply-btn" data-reply="${i}">${r.label}${r.cost ? `<span class="reply-cost">${r.cost}</span>` : ''}</button>`).join('');
  for (const btn of el.replies.querySelectorAll('[data-reply]')) {
    btn.addEventListener('click', () => {
      const reply = (state.dialogue.replies || [])[Number(btn.dataset.reply)];
      if (!reply) return;
      // A reply can carry a real engine action — Miso's haul offer is
      // accepted here, so the branch point lives in the dialogue.
      if (reply.actionId) {
        playResolution({ actionId: reply.actionId });
        return;
      }
      state = cloneState(state);
      state.dialogue = reply.reply;
      render();
    });
  }
}

function render() {
  el.scene.innerHTML = sceneSvg(state.scene, state);
  el.miso.innerHTML = state.scene === 'yard' ? misoSvg() : '';
  el.miso.style.display = state.scene === 'yard' ? '' : 'none';
  el.nia.innerHTML = niaSvg(fx.pose);
  el.nia.style.left = `${state.niaX - 116}px`;
  el.nia.style.top = state.scene === 'gate' ? '260px' : (state.scene === 'shed' ? '242px' : '200px');

  const tide = tideFor(state);
  el.tidePips.innerHTML = [1, 2, 3, 4, 5].map((i) => `<i class="${i <= tide ? 'on' : ''}"></i>`).join('');
  el.tideNum.textContent = `${tide}/5`;
  el.journalNum.textContent = `${journalCount(state)}/5`;
  // Moves against the active route's par — the same ledger the
  // medal and fork price, so the hero surface quantifies state
  // from Frame 1 and the count climbs monotonically per beat.
  el.actionsNum.textContent = `${state.moves || 0}/${parFor(state)}`;
  el.journalBadge.hidden = !fx.journalBadge;
  el.titleHeader.textContent = SCENE_TITLES[state.scene] || SCENE_TITLES.yard;
  // The finale fork: both branch outcomes priced side by side on
  // the win screen — the route taken dominant with its flame
  // state, the route not taken dimmed and tagged REPLAY. Built
  // from finaleForkFor so the panel prices the same ledger as
  // the medal, the pennant, and the lantern flame in the scene.
  const fork = finaleForkFor(state);
  if (fork) {
    const card = (key, data) => {
      const chosen = fork.chosen === key;
      return `<div class="fork-card${chosen ? ' chosen' : ' replay'}">
        ${flameGlyphSvg(key === 'haul' ? 'low' : 'steady')}
        <div class="fork-text">
          <div class="fork-route">${data.route} <span class="fork-par">${data.par}</span></div>
          <div class="fork-flame-name">${data.flame}</div>
          <div class="fork-tag">${chosen ? `${fork.moves}/${data.par} ${fork.stars}` : 'REPLAY'}</div>
        </div>
      </div>`;
    };
    el.finaleFork.innerHTML = `<div class="fork-cards">${card('haul', fork.haul)}${card('crank', fork.crank)}</div>
      <div class="fork-cost">${fork.costLine}</div>`;
    el.finaleFork.hidden = false;
  } else {
    el.finaleFork.hidden = true;
  }
  const medal = medalFor(state);
  if (medal) {
    const charm = medal.charm ? '<span class="charm-badge">♪ LUCK NOTE</span>' : '';
    el.medal.innerHTML = `${medal.label} ${medal.stars} · <span class="medal-score">${medal.moves}/${medal.par}</span> · ${medal.flame}${charm}`;
    el.medal.hidden = false;
    el.routeBadge.textContent = medal.route;
    el.routeBadge.hidden = false;
    el.replayHint.textContent = replayHintFor(state);
    el.replayHint.hidden = false;
  } else {
    el.medal.hidden = true;
    el.routeBadge.hidden = true;
    el.replayHint.hidden = true;
  }
  el.objective.textContent = objectiveFor(state);
  el.undo.disabled = state.history.length === 0;
  el.reset.textContent = resetArmed ? 'SURE?' : 'RESET';
  el.reset.classList.toggle('armed', resetArmed);

  if (fx.banner) {
    el.banner.textContent = fx.banner;
    el.banner.hidden = false;
  } else {
    el.banner.hidden = true;
  }

  renderHotspots();
  renderDialogue();
  renderInventory();
  renderCursorPill();
  renderFx();
}

// ------------------------------------------------------------ interaction

function playResolution(resolved) {
  if (resolved.actionId) {
    const result = applyAction(state, resolved.actionId);
    if (!result) return;
    state = result.state;
    fx.pop = result.pop;
    fx.journalBadge = result.journalDelta > 0;
    fx.glowItem = result.pop ? SLOT_ORDER.find((id) => result.pop.text.includes(ITEMS[id].name)) || null : null;
    fx.pose = 'stand';
  } else if (resolved.dialogue) {
    state = cloneState(state);
    state.dialogue = resolved.dialogue;
    fx.pop = null;
    fx.journalBadge = false;
    fx.glowItem = null;
    // The bell's secret note: feedback bundle without an engine action,
    // so the solver's state graph (and its 932 states) never sees it.
    if (resolved.secret === 'bell') {
      state.secretBell = true;
      fx.pop = SECRET_BELL_POP;
    }
  }
  render();
}

function onHotspot(hotspotId) {
  if (walking) return;
  const spot = (HOTSPOTS[state.scene] || []).find((h) => h.id === hotspotId);
  const resolved = state.selected && spot && !spot.nav
    ? resolveUse(state, hotspotId, state.selected)
    : resolveClick(state, hotspotId);
  const targetX = spot ? spot.standX : state.niaX;
  if (shot || targetX === state.niaX) {
    state.niaX = targetX;
    playResolution(resolved);
    return;
  }
  walking = true;
  state.niaX = targetX;
  el.nia.style.left = `${state.niaX - 116}px`;
  setTimeout(() => {
    walking = false;
    playResolution(resolved);
  }, 360);
}

function onSlot(itemId) {
  if (!state.items[itemId]) return;
  state = cloneState(state);
  state.selected = state.selected === itemId ? null : itemId;
  render();
}

el.undo.addEventListener('click', () => {
  const restored = undo(state);
  if (restored) {
    state = restored;
    fx = { pop: null, journalBadge: false, banner: null, pose: 'stand', glowItem: null };
    render();
  }
});

el.reset.addEventListener('click', () => {
  if (!resetArmed) {
    resetArmed = true;
    render();
    return;
  }
  resetArmed = false;
  state = createState(1);
  fx = { pop: null, journalBadge: false, banner: null, pose: 'stand', glowItem: null };
  render();
});

document.addEventListener('keydown', (event) => {
  if (event.key >= '1' && event.key <= '5') {
    const itemId = SLOT_ORDER[Number(event.key) - 1];
    if (itemId) onSlot(itemId);
  } else if (event.key === 'u' || event.key === 'U') {
    el.undo.click();
  } else if (event.key === 'r' || event.key === 'R') {
    el.reset.click();
  }
});

// ------------------------------------------------------------ staging

function stageShot() {
  let s = createState(1);
  const results = [];
  for (const actionId of shot.actions) {
    const result = applyAction(s, actionId);
    if (!result) throw new Error(`shot ${shotName}: action ${actionId} not applicable`);
    s = result.state;
    results.push(result);
  }
  s.selected = shot.select || null;
  // The secret bell note is a click-resolution beat, not an engine
  // action; staging sets it directly so the climax charm badge shows a
  // state the player can genuinely reach before the gate opens.
  if (shot.secretBell) s.secretBell = true;
  s.dialogue = shot.dialogueFrom === 'opening'
    ? OPENING_LINE
    : results[shot.dialogueFrom].dialogue;
  s.niaX = shot.niaX;
  state = s;
  fx = {
    pop: shot.popFrom === null || shot.popFrom === undefined ? null : results[shot.popFrom].pop,
    journalBadge: results[results.length - 1].journalDelta > 0,
    banner: shot.banner || null,
    pose: shot.niaPose || 'stand',
    glowItem: shot.popFrom === null || shot.popFrom === undefined
      ? null
      : SLOT_ORDER.find((id) => results[shot.popFrom].pop.text.includes(ITEMS[id].name)) || null,
  };
  el.stage.classList.add('shot');
  render();
  drawRain(rainAdvance(cloneRain(state.rain), shot.rainTicks || 40, 64, 1280, 800));
}

function fitStage() {
  if (shot) return;
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800, 1);
  el.stage.style.transform = `scale(${scale})`;
}

function dumpProbe() {
  const stageRect = el.stage.getBoundingClientRect();
  const rects = [];
  const add = (name, r) => rects.push({
    name,
    x: Math.round(r.left - stageRect.left),
    y: Math.round(r.top - stageRect.top),
    w: Math.round(r.width),
    h: Math.round(r.height),
  });
  for (const node of el.stage.querySelectorAll('[data-probe]')) {
    if (node.hidden) continue;
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) add(node.dataset.probe, r);
  }
  // Nia's head zone at dominant scale: the hat and full face a pill
  // must never cover (233px-wide figure, head band 216x159 from
  // hat apex to scarf).
  rects.push({ name: 'nia-head', x: state.niaX - 108, y: state.scene === 'gate' ? 289 : (state.scene === 'shed' ? 271 : 229), w: 216, h: 159 });
  if (state.scene === 'yard') rects.push({ name: 'miso', x: 215, y: 396, w: 180, h: 144 });
  for (const ink of fx.burstInk || []) rects.push(ink);
  el.probeOut.textContent = JSON.stringify(rects);
}

if (shot) {
  stageShot();
  if (probeMode) dumpProbe();
} else {
  render();
  fitStage();
  window.addEventListener('resize', fitStage);
  setInterval(() => drawRain(rainFrame(state.rain, 64, 1280, 800)), 60);
}
