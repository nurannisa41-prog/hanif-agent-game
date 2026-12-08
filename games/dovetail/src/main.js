// Boot and the one loop: DOVETAIL is event-driven (DOM tiles, no canvas loop),
// so main.js wires input, paints the stage, and — for screenshots — stages a
// deterministic scene instead of running the game.
//
// ?seed=N starts a seeded replay bench (5 generated bridges). ?shot=gameplay|
// rules|complete stages that scene, paints it twice and sets window.__shotReady
// for a screenshot. ?probe=1 writes a bounding-box audit into the DOM.
import { createRun } from "./state.js";
import { CURATED, generatePuzzle } from "./puzzles.js";
import { render, buildKeyboard } from "./render.js";
import { createInput } from "./input.js";
import { stageShot } from "./shots.js";

const params = new URLSearchParams(window.location.search);
const shot = params.get("shot");
const seedParam = Number.parseInt(params.get("seed") ?? "", 10);
const probe = params.get("probe") === "1";

// Every element id main.js and render.js use; each id doubles as the key in
// the element map below, so the map is built from the list, not written out.
const ELEMENT_IDS = [
  "bridgeId", "scoreVal", "starsVal", "soundBtn", "helpBtn",
  "railFill", "railPar", "railText", "sideBadge", "ribbon", "gapNote",
  "candidateWord", "candidateHint", "feedback", "keyboard",
  "hintBtn", "undoBtn", "flipBtn", "howBtn", "howto", "playBtn",
  "bridgeDone", "doneKicker", "doneStars", "doneLine", "doneSub",
  "ledger", "ledgerRank", "ledgerScore", "ledgerStars", "ledgerSaved",
  "ledgerRows", "newBenchBtn", "replayBtn",
];
const dom = {};
for (const id of ELEMENT_IDS) {
  dom[id] = document.getElementById(id);
}
const statusEl = document.getElementById("status");

function announce(message) {
  statusEl.textContent = message;
}

buildKeyboard(dom);

// A seed starts a generated replay bench; otherwise the curated bench.
let game;
if (Number.isInteger(seedParam) && shot === null) {
  const puzzles = [];
  let i = 0;
  while (i < 5) {
    const p = generatePuzzle(seedParam + i * 7919);
    if (p) {
      puzzles.push(p);
    }
    i += 1;
  }
  if (puzzles.length === 5) {
    game = createRun(puzzles);
  } else {
    game = createRun(CURATED);
  }
} else {
  game = createRun(CURATED);
}

const input = createInput(game, dom, render, announce);

if (shot) {
  stageShot(shot, game);
  render(game, dom);
  render(game, dom);
  window.__shotReady = true;
} else {
  render(game, dom);
  announce("DOVETAIL. How to play is open. Press Enter or Play the Bench to start.");
}

// Bounding-box probe (?probe=1): audit every visible tile and HUD region for
// overflow past the 1280×800 stage and for overlapping text, and write the
// JSON into the DOM so a headless --dump-dom run can read it.
if (probe) {
  const stage = document.getElementById("stage");
  const stageRect = stage.getBoundingClientRect();
  const issues = [];
  const checkRect = (el, label) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      return;
    }
    const pastLeft = r.left < stageRect.left - 0.5;
    const pastTop = r.top < stageRect.top - 0.5;
    const pastRight = r.right > stageRect.right + 0.5;
    const pastBottom = r.bottom > stageRect.bottom + 0.5;
    if (pastLeft || pastTop || pastRight || pastBottom) {
      const box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      issues.push(label + " escapes stage: " + JSON.stringify(box));
    }
    const clipsX = el.scrollWidth > el.clientWidth + 1;
    const clipsY = el.scrollHeight > el.clientHeight + 1;
    if (clipsX || clipsY) {
      issues.push(label + " clips its text");
    }
  };
  const hud = ["#topbar", "#railRow", "#bench", "#candidateRow", "#keyboard", "#footer"];
  for (const sel of hud) {
    checkRect(document.querySelector(sel), sel);
  }
  for (const tile of document.querySelectorAll(".tile, .joint-badge, .gap-slot")) {
    // Joint tiles wear dovetail teeth that intentionally stick out 11px top
    // and bottom; only their letter must fit, so skip the clip check for them.
    if (!tile.classList.contains("joint")) {
      checkRect(tile, tile.className);
    } else {
      const r = tile.getBoundingClientRect();
      const pastLeft = r.left < stageRect.left - 0.5;
      const pastRight = r.right > stageRect.right + 0.5;
      if (pastLeft || pastRight) {
        issues.push(tile.className + " escapes stage horizontally");
      }
    }
  }
  // Overlapping tiles: two tiles sharing a slot centre is a layout bug.
  const seen = new Map();
  for (const tile of document.querySelectorAll("#ribbon .tile:not(.ghost)")) {
    const key = tile.style.left;
    if (seen.has(key)) {
      issues.push("two tiles at " + key + ": " + seen.get(key) + " + " + tile.textContent);
    }
    seen.set(key, tile.textContent);
  }
  const pre = document.createElement("pre");
  pre.id = "probe-out";
  pre.textContent = JSON.stringify({
    stage: { w: stageRect.width, h: stageRect.height },
    scrollW: stage.scrollWidth, scrollH: stage.scrollHeight,
    tiles: document.querySelectorAll("#ribbon .tile").length,
    issues: issues,
  });
  document.body.appendChild(pre);
  window.__shotReady = true;
}
