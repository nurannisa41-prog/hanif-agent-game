// main.js — STARLIT SURVEY's boot and frame loop: builds the expedition from the
// ?seed=, stages a ?shot= scene when asked, then runs the fixed-step simulation
// (60 ticks a second, whatever the display rate) and draws chart, flight, surface,
// title or end screens with the shared HUD.

import { VIEW } from './config.js';
import { hashSeed } from './rng.js';
import { newExpedition } from './state.js';
import { stepGame, systemAtPoint } from './sim.js';
import { drawChart, drawSystem, drawSurface, drawTitle, drawEnd, chartPoint, titleRects } from './render.js';
import { drawHud, tickerRect, plateRect, plateLines, keycapRect, toastInfo } from './hud.js';
import { createInput, consumePress, consumeClick, thrustVector, driveVector } from './input.js';
import { stageShot, stagePortfolio, summarize } from './shots.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
// Numeric ?seed= values are used raw (so staging harnesses and the browser
// agree on the galaxy); word seeds go through the string hash.
const seedParam = params.get('seed');
const seed = seedParam === null ? 20261205
  : /^\d+$/.test(seedParam) ? Number(seedParam) >>> 0 : hashSeed(seedParam);
const shotName = params.get('shot');
const pshotName = params.get('pshot');

let state = newExpedition(seed);
let frozen = false;
if (pshotName) {
  stagePortfolio(state, pshotName);
  frozen = true;
} else if (shotName) {
  stageShot(state, shotName);
  frozen = true;
}
// Read-only state summary for screenshot probes and play-tests.
window.__stateSummary = () => summarize(state);
window.__gameState = () => state;
window.__chartPoint = (id) => chartPoint(state, state.galaxy.systems[id] || state.galaxy.core);
// Layout evidence for the 256 probe: chart badge/chip rects + HUD plates.
window.__chartLayout = () => globalThis.__lastChartLayout || null;
window.__hudRects = () => ({ ticker: tickerRect(state), plate: plateRect(state), plateLines: plateLines(state), keycaps: keycapRect(state.mode), toast: toastInfo(state) });
// Title chip rects + overlay state for screenshot probes.
window.__titleRects = () => ({ ...titleRects(), help: !!state.titleHelp });

const input = createInput(canvas);
canvas.addEventListener('mousedown', (e) => {
  audio.ensureAudio();
  if (state.mode !== 'title') return;
  // Title clicks route by chip: the controls chip toggles the HOW TO
  // FLY overlay, a click while it is open closes it, anything else
  // begins the expedition (the CTA chip included).
  const rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
  const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  const chip = titleRects().controls;
  const onControls = chip && x >= chip.x && x <= chip.x + chip.w && y >= chip.y && y <= chip.y + chip.h;
  if (state.titleHelp) state.titleHelp = false;
  else if (onControls) state.titleHelp = true;
  else startExpedition();
});
window.addEventListener('keydown', () => audio.ensureAudio());

/** Leave the title screen and begin surveying. */
function startExpedition() {
  state.mode = 'flight';
  statusEl.textContent = 'Expedition begun. Survey worlds, recover 4 relics, chart the core.';
}

/** Restart after an expedition ends, same seed for a fair retry. */
function restartExpedition() {
  state = newExpedition(seed);
  startExpedition();
}

/** Translate raw input into one tick of sim input for the current mode. */
function tickInput() {
  const thrust = thrustVector(input);
  const click = consumeClick(input);
  return {
    thrustX: thrust.x,
    thrustY: thrust.y,
    scan: input.keys.has('Space') || input.keys.has('KeyF'),
    land: consumePress(input, 'KeyL'),
    chart: consumePress(input, 'KeyM') || consumePress(input, 'Tab'),
    move: driveVector(input),
    drill: input.keys.has('Space') || input.keys.has('KeyF') || input.mouse.down,
    click,
    hoverSystem: state.mode === 'chart' ? systemAtPoint(state, input.mouse.x, input.mouse.y) : null,
  };
}

/** Play the sound for a sim event. */
function playEvent(event) {
  if (event === 'survey') audio.playDiscovery();
  else if (event === 'drill') audio.playDrillDone();
  else if (event === 'jump') audio.playJump();
  else if (event === 'denied') audio.playDenied();
  else if (event === 'storm') audio.playStorm();
  else if (event === 'trade') audio.playScanPing(0.6);
}

/** Draw the current screen; HUD rides on the three play modes. */
function draw() {
  if (state.mode === 'title') drawTitle(ctx, state);
  else if (state.mode === 'end') drawEnd(ctx, state);
  else if (state.mode === 'chart') { drawChart(ctx, state); drawHud(ctx, state); }
  else if (state.mode === 'surface') { drawSurface(ctx, state); drawHud(ctx, state); }
  else { drawSystem(ctx, state); drawHud(ctx, state); }
  if (state.mode !== 'title') {
    const last = state.log[state.log.length - 1];
    if (last) statusEl.textContent = last.text;
  }
}

let lastTime = 0;
let accumulator = 0;
const STEP_MS = 1000 / 60;

/** Frame loop: fixed-step sim, then one draw. Frozen in shot mode. */
function frame(now) {
  requestAnimationFrame(frame);
  if (!frozen) {
    if (state.mode === 'title' && (consumePress(input, 'Enter') || consumePress(input, 'Space'))) {
      startExpedition();
    }
    if (state.mode === 'title' && consumePress(input, 'KeyC')) {
      state.titleHelp = !state.titleHelp;
    }
    if (state.mode === 'title' && state.titleHelp && consumePress(input, 'Escape')) {
      state.titleHelp = false;
    }
    if (state.mode === 'end' && consumePress(input, 'KeyR')) {
      restartExpedition();
    }
    if (lastTime === 0) lastTime = now;
    accumulator += Math.min(120, now - lastTime);
    lastTime = now;
    let steps = 0;
    while (accumulator >= STEP_MS && steps < 5) {
      const events = stepGame(state, tickInput(), 1 / 60);
      events.forEach(playEvent);
      if (state.scan.active && state.tick % 14 === 0) audio.playScanPing(state.scan.progress);
      accumulator -= STEP_MS;
      steps += 1;
    }
    if (steps === 5) accumulator = 0;
  }
  draw();
  if (shotName || pshotName) window.__shotReady = true;
}

requestAnimationFrame(frame);
