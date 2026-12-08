// input.js — keyboard + mouse parity for DOVETAIL. Every action the keyboard
// offers (type, Enter lock, Tab flip, Z undo, H hint, ? help, S sound) has a
// clickable twin: the on-screen keys, the footer buttons, and the tiles
// themselves (click a link tile to lift it off the bench).
//
// The module owns no state: it calls the state functions, asks the renderer
// to repaint, and plays the matching sound.
import {
  lockCandidate, undo, undoToWord, flipSide, useHint, nextBridge, createRun,
} from "./state.js";
import { CURATED, generatePuzzle } from "./puzzles.js";
import { cleanWord } from "./lexicon.js";
import * as audio from "./audio.js";

const BEST_KEY = "dovetail-best-score";

// Read the saved best run score (0 when storage is unavailable).
export function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY) ?? "0";
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      return 0;
    }
    return parsed;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

// Wire every control. `render` repaints after each action; `announce` feeds
// the screen-reader status line. Returns a handle with `advance()` for the
// bridge-done auto-advance timer.
export function createInput(game, dom, render, announce) {
  let advanceTimer = 0;

  function repaint() {
    render(game, dom);
  }

  function clearAdvance() {
    if (advanceTimer) {
      window.clearTimeout(advanceTimer);
      advanceTimer = 0;
    }
  }

  function scheduleAdvance() {
    clearAdvance();
    advanceTimer = window.setTimeout(() => {
      advance();
    }, 3500);
  }

  function advance() {
    clearAdvance();
    if (game.screen !== "bridgeDone") {
      return;
    }
    const more = nextBridge(game);
    if (more) {
      audio.tick();
      announce("Bridge " + (game.bridgeIndex + 1) + " of " + game.puzzles.length + ".");
    } else {
      audio.fanfare();
      announce("Bench complete. " + game.totalScore + " points, " + game.totalStars + " stars.");
      if (game.totalScore > readBest()) {
        saveBest(game.totalScore);
      }
    }
    repaint();
  }

  function lock() {
    const ev = lockCandidate(game);
    if (ev.type === "locked") {
      audio.clack();
      if (ev.events.includes("doubleLock")) {
        audio.snap();
      }
      if (ev.grade) {
        announce(ev.points + " points.");
      } else {
        announce("");
      }
    } else if (ev.type === "bridgeDone") {
      audio.win();
      if (ev.result.doubleLock) {
        audio.snap();
      }
      announce("Bridge complete. " + ev.result.stars + " stars, " + ev.result.points + " points.");
      scheduleAdvance();
    } else if (ev.type === "rejected") {
      audio.error();
      announce(ev.reason);
    }
    repaint();
  }

  function typeLetter(ch) {
    const br = game.bridge;
    if (game.screen !== "play" || br.done) {
      return;
    }
    if (br.candidate.length >= 8) {
      return;
    }
    br.candidate = cleanWord(br.candidate + ch);
    br.message = "";
    audio.tick();
    repaint();
  }

  function backspace() {
    const br = game.bridge;
    if (game.screen !== "play" || br.done) {
      return;
    }
    if (br.candidate.length > 0) {
      br.candidate = br.candidate.slice(0, -1);
      br.message = "";
    } else {
      undo(game);
    }
    repaint();
  }

  function doUndo() {
    if (game.screen !== "play") {
      return;
    }
    const undone = undo(game);
    if (undone) {
      audio.tick();
      repaint();
    }
  }

  function doHint() {
    if (game.screen !== "play") {
      return;
    }
    const hint = useHint(game);
    if (hint) {
      audio.snap();
    } else {
      audio.error();
    }
    repaint();
  }

  function doFlip() {
    if (game.screen !== "play") {
      return;
    }
    flipSide(game);
    audio.tick();
    repaint();
  }

  function toggleHowto() {
    if (game.screen === "howto") {
      game.screen = "play";
      audio.tick();
    } else if (game.screen === "play") {
      game.screen = "howto";
      audio.tick();
    }
    repaint();
  }

  function toggleSound() {
    game.soundOn = !game.soundOn;
    audio.setEnabled(game.soundOn);
    if (game.soundOn) {
      audio.tick();
    }
    repaint();
  }

  function newBench(seed) {
    const puzzles = [];
    let s = seed;
    if (s === undefined || s === null) {
      s = Math.floor(Math.random() * 100000);
    }
    let i = 0;
    while (i < 5) {
      const p = generatePuzzle(s + i * 7919);
      if (p) {
        puzzles.push(p);
      }
      i += 1;
    }
    if (puzzles.length < 5) {
      // A seed that yields fewer than 5 benches falls back to the curated set.
      game.puzzles = CURATED;
    } else {
      game.puzzles = puzzles;
    }
    game.bridgeIndex = 0;
    // Rebuild the run cleanly around the new puzzle list.
    const fresh = createRun(game.puzzles);
    fresh.soundOn = game.soundOn;
    Object.assign(game, fresh);
    game.screen = "play";
    audio.tick();
    announce("New bench. Five fresh bridges.");
    repaint();
  }

  function replayBench() {
    const fresh = createRun(CURATED);
    fresh.soundOn = game.soundOn;
    Object.assign(game, fresh);
    game.screen = "play";
    audio.tick();
    announce("Same bench, fresh start.");
    repaint();
  }

  // ---- physical keyboard ----
  window.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      if (game.screen === "play") {
        doFlip();
      }
      return;
    }
    if (event.key === "Enter") {
      if (game.screen === "bridgeDone") {
        advance();
      } else if (game.screen === "play") {
        lock();
      } else if (game.screen === "howto") {
        toggleHowto();
      }
      return;
    }
    if (event.key === "Escape") {
      if (game.screen === "howto") {
        toggleHowto();
      }
      clearAdvance();
      return;
    }
    if (game.screen !== "play") {
      return;
    }
    if (/^[a-zA-Z]$/.test(event.key)) {
      typeLetter(event.key.toUpperCase());
    } else if (event.key === "Backspace") {
      event.preventDefault();
      backspace();
    } else if (event.key === "z" || event.key === "Z") {
      doUndo();
    } else if (event.key === "h" || event.key === "H") {
      doHint();
    } else if (event.key === "?") {
      toggleHowto();
    } else if (event.key === "s" || event.key === "S") {
      toggleSound();
    }
  });

  // ---- on-screen keyboard ----
  dom.keyboard.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-key]");
    if (!btn) {
      return;
    }
    const key = btn.dataset.key;
    if (key === "Enter") {
      lock();
    } else if (key === "Backspace") {
      backspace();
    } else {
      typeLetter(key);
    }
  });

  // ---- bench tiles: click a link tile (or its joint) to lift it ----
  dom.ribbon.addEventListener("click", (event) => {
    const tile = event.target.closest("[data-remove]");
    if (!tile || game.screen !== "play") {
      return;
    }
    const lifted = undoToWord(game, Number(tile.dataset.remove));
    if (lifted) {
      audio.tick();
      repaint();
    }
  });

  // ---- footer + header buttons ----
  dom.hintBtn.addEventListener("click", doHint);
  dom.undoBtn.addEventListener("click", doUndo);
  dom.flipBtn.addEventListener("click", doFlip);
  dom.howBtn.addEventListener("click", toggleHowto);
  dom.helpBtn.addEventListener("click", toggleHowto);
  dom.soundBtn.addEventListener("click", toggleSound);
  dom.playBtn.addEventListener("click", toggleHowto);
  dom.newBenchBtn.addEventListener("click", () => newBench());
  dom.replayBtn.addEventListener("click", replayBench);

  return { advance: advance, clearAdvance: clearAdvance };
}
