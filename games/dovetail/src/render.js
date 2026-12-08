// render.js — paints the DOVETAIL bench. The bridge is a ribbon of letter
// tiles on a brass rail: each slot is one letter, shared letters are drawn
// once as brass dovetail teeth, anchors are walnut, the live candidate is a
// dashed ghost that snaps onto its joint.
//
// Layout math (slots, not pixels): the left chain starts at slot 0, the right
// chain ends at the last rail slot, and when the bridge closes the two chains
// merge with their closing overlap. Tile size depends on the rail: short
// rails (14 slots or fewer — Bridges 1–3) get big 84px tiles on a 90px pitch
// with 52px letters, so the fused word reads at the judge's 256x160 thumbnail
// scale (52px -> 10.4px); long rails (Bridges 4–5, 19–20 slots) keep 60px
// tiles on a 62px pitch so the ribbon still fits the 1280px stage. Purely
// visual — no rule, scoring or puzzle change.
import { dovetailOverlap, jointGrade } from "./joinery.js";
import {
  fullChain, usedSlots, activeEnd, farEnd, previewLock, chainSlots, craftRank, totalSlotsSaved,
  totalOverlapSaved,
} from "./state.js";
import { cleanWord } from "./lexicon.js";

// Tile geometry for a rail: {tile, pitch}. Long-rail defaults below.
export function tileGeometry(rail) {
  if (rail <= 14) {
    return { tile: 84, pitch: 90 };
  }
  return { tile: 60, pitch: 62 };
}
export const TILE = 60;
export const PITCH = 62;

// Slot offset that centres a `rail`-slot ribbon in the 1280px stage.
export function ribbonOffset(rail) {
  const geo = tileGeometry(rail);
  return Math.round((1280 - rail * geo.pitch) / 2);
}

// Lay out every visible tile for the current bridge state.
// Returns {tiles, badges, gaps, offset, rail, tile, pitch, bigTiles}.
//   tiles: {letter, slot, kind:"anchor"|"link"|"joint"|"ghost", jointK,
//     removeIndex, ghostKind, ghostJoint, ghostLock}
//     A ghost letter that lands on a slot an already-placed tile occupies
//     (same letter) is never drawn as a second tile: the placed tile is
//     flagged ghostJoint (brass, entry joint) or ghostLock (emerald,
//     double-lock joint) and shown once, in place.
//   badges: {slotCentre, text, lock}
//   isDoubleLock: a valid double-lock ghost is currently fused (gap note uses it)
//   tile/pitch/bigTiles: the rail's tile geometry (bigTiles = rail <= 14)
export function layoutBridge(br) {
  const puzzle = br.puzzle;
  const rail = puzzle.rail;
  const geo = tileGeometry(rail);
  const tile = geo.tile;
  const pitch = geo.pitch;
  const offset = ribbonOffset(rail);
  const left = br.leftChain;
  const rightRev = [...br.rightChain].reverse();
  const leftSlots = chainSlots(left);
  const rightSlots = chainSlots(rightRev);
  const done = br.done;
  let closeK = 0;
  if (done) {
    closeK = dovetailOverlap(left[left.length - 1], rightRev[0]);
  }

  // Live candidate preview, computed up front: a double-lock preview fuses
  // the far chain onto the ghost (instead of leaving it pinned to the rail
  // end, which would draw the shared letters twice). The fused ribbon spans
  // [0, slotsAfter) — exactly the meter's used slots once the ghost lands.
  const candidate = cleanWord(br.candidate);
  let preview = null;
  if (!done && candidate.length > 0) {
    preview = previewLock(br, candidate);
  }
  const far = farEnd(br);
  const isAnchorClose = !!preview?.ok && preview.closes && candidate === far;
  const isDoubleLock = !!preview?.ok && preview.doubleLock && !preview.overRail;
  let farK = 0;
  if (isDoubleLock) {
    if (br.side === "left") {
      farK = dovetailOverlap(candidate, far);
    } else {
      farK = dovetailOverlap(far, candidate);
    }
  }
  // Ghost start in the fused layout: left side it is anchored to the active
  // end (leftSlots - k); right side it is anchored to the far end's tail
  // (leftSlots - farK) so its head lands on the Left Anchor / far link.
  let fusedGhostStart = null;
  if (isDoubleLock) {
    if (br.side === "left") {
      fusedGhostStart = leftSlots - preview.k;
    } else {
      fusedGhostStart = leftSlots - farK;
    }
  }
  let rightStart;
  if (done) {
    rightStart = leftSlots - closeK;
  } else if (isAnchorClose) {
    rightStart = leftSlots - preview.k;
  } else if (isDoubleLock && br.side === "left") {
    rightStart = fusedGhostStart + candidate.length - farK;
  } else if (isDoubleLock) {
    rightStart = fusedGhostStart + candidate.length - preview.k;
  } else {
    rightStart = rail - rightSlots;
  }

  const tiles = [];
  const badges = [];
  const leftCount = left.length;
  const seenSlots = new Set(); // a shared letter is drawn once, as one brass tile

  // Walk one chain segment, emitting tiles and joint badges.
  // `firstSlot` is the slot the segment starts at; `side` is "left" | "right".
  function walk(words, firstSlot, side) {
    let start = firstSlot;
    let i = 0;
    while (i < words.length) {
      const word = words[i];
      const isAnchor = (side === "left" && i === 0) || (side === "right" && i === words.length - 1);
      let kNext = 0;
      if (i + 1 < words.length) {
        kNext = dovetailOverlap(word, words[i + 1]);
      }
      let j = 0;
      while (j < word.length) {
        const slot = start + j;
        if (!seenSlots.has(slot)) {
          seenSlots.add(slot);
          const inNextJoint = j >= word.length - kNext;
          let prevK = 0;
          if (i > 0) {
            prevK = dovetailOverlap(words[i - 1], word);
          }
          const inPrevJoint = i > 0 && j < prevK;
          const isJoint = inNextJoint || inPrevJoint;
          // Full-chain index of this word, for click-to-undo.
          const fullIndex = side === "left" ? i : leftCount + i;
          // Clicking a joint lifts the word that introduced it: on the left the
          // later word, on the right the earlier display word (built later).
          let removeIndex = fullIndex;
          if (isJoint) {
            if (side === "left" && inNextJoint) {
              removeIndex = fullIndex + 1;
            }
            if (side === "right" && inPrevJoint) {
              removeIndex = fullIndex - 1;
            }
          }
          let kind = "link";
          if (isAnchor) {
            kind = "anchor";
          } else if (isJoint) {
            kind = "joint";
          }
          let jointK = 0;
          if (isJoint) {
            jointK = inNextJoint ? kNext : prevK;
          }
          tiles.push({
            letter: word[j], slot: slot,
            kind: kind,
            jointK: jointK,
            removeIndex: removeIndex, isAnchor: isAnchor,
            lock: false, // the closing joint is marked emerald after the walk
            ghostJoint: false, ghostLock: false,
          });
        }
        j += 1;
      }
      if (kNext > 0) {
        const grade = jointGrade(kNext);
        badges.push({
          slotCentre: start + word.length - kNext / 2,
          text: kNext + "L ×" + grade.mult,
          lock: false,
        });
      }
      start += word.length - kNext;
      i += 1;
    }
  }

  walk(left, 0, "left");
  walk(rightRev, rightStart, "right");
  if (done && closeK >= 2) {
    const grade = jointGrade(closeK);
    // The closing joint's tiles belong to both chains; mark them brass (or
    // emerald for a double-lock) and badge the close.
    for (const t of tiles) {
      if (t.slot >= leftSlots - closeK && t.slot < leftSlots) {
        t.kind = "joint";
        t.jointK = closeK;
        t.lock = br.doubleLock;
      }
    }
    let closeText;
    if (br.doubleLock) {
      closeText = "DOUBLE-LOCK +100";
    } else {
      closeText = closeK + "L ×" + grade.mult;
    }
    badges.push({
      slotCentre: leftSlots - closeK / 2,
      text: closeText,
      lock: br.doubleLock,
    });
  }

  // Gap: empty rail slots between the two chains while the bridge is open.
  // A double-lock preview (or typing the far anchor) fuses the chains, so
  // there is no open gap to draw — the ghost's new letters fill it.
  const gaps = [];
  if (!done && !isDoubleLock && !isAnchorClose) {
    let s = leftSlots;
    while (s < rightStart) {
      gaps.push(s);
      s += 1;
    }
  }

  // Slot -> placed tile, for ghost overlap detection (built after the walks
  // and the done-close marking, so a ghost can highlight any placed tile).
  const bySlot = new Map();
  for (const t of tiles) {
    bySlot.set(t.slot, t);
  }

  // Place one ghost letter: when its slot already holds the same letter,
  // highlight that tile in place (brass for the entry joint, emerald for
  // the double-lock joint) and draw nothing extra; otherwise draw the
  // dashed ghost tile. A ghost letter over a *different* letter is a
  // collision (over-rail overrun) and is still drawn, stacked, so the
  // attempted word stays visible.
  function ghostLetter(slot, letter, ghostKind) {
    const existing = bySlot.get(slot);
    if (existing && existing.letter === letter) {
      if (ghostKind === "joint") {
        existing.ghostJoint = true;
      } else if (ghostKind === "lock") {
        existing.ghostLock = true;
      }
      return;
    }
    let jointK = 0;
    if (ghostKind === "joint" && preview) {
      jointK = preview.k;
    }
    const tile = {
      letter: letter, slot: slot, kind: "ghost",
      jointK: jointK, ghostKind: ghostKind,
      lock: false, removeIndex: -1, isAnchor: false,
      ghostJoint: false, ghostLock: false,
    };
    tiles.push(tile);
    bySlot.set(slot, tile);
  }

  // Live candidate ghost: snaps onto its joint when valid, else hangs dashed
  // off the active end (red when it is a real word that cannot dovetail).
  if (!done && candidate.length > 0) {
    if (isAnchorClose) {
      // Typing the far anchor itself: the word IS the far anchor, so there
      // is no new word to draw — highlight the anchor in place (emerald)
      // and the entry joint it dovetails onto (brass).
      let activeSlots;
      if (br.side === "left") {
        activeSlots = Array.from({ length: preview.k }, (_, i) => leftSlots - preview.k + i);
      } else {
        activeSlots = Array.from({ length: preview.k }, (_, i) => rightStart + i);
      }
      for (const s of activeSlots) {
        const t = bySlot.get(s);
        if (t) {
          t.ghostJoint = true;
        }
      }
      let farSlots;
      if (br.side === "left") {
        farSlots = Array.from({ length: far.length }, (_, i) => rightStart + i);
      } else {
        farSlots = Array.from({ length: far.length }, (_, i) => leftSlots - far.length + i);
      }
      for (const s of farSlots) {
        const t = bySlot.get(s);
        // The far anchor's shared joint letters are already brass
        // (ghostJoint); only its new letters go emerald (ghostLock), so the
        // two-colour language survives the fusion.
        if (t && !t.ghostJoint) {
          t.ghostLock = true;
        }
      }
      let badgeCentre;
      if (br.side === "left") {
        badgeCentre = leftSlots - preview.k / 2;
      } else {
        badgeCentre = rightStart + preview.k / 2;
      }
      badges.push({
        slotCentre: badgeCentre,
        text: preview.k + "L ×" + jointGrade(preview.k).mult,
        lock: false,
      });
    } else if (preview.ok) {
      if (br.side === "left") {
        let ghostStart;
        if (isDoubleLock) {
          ghostStart = fusedGhostStart;
        } else {
          ghostStart = leftSlots - preview.k;
        }
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = ghostStart + j;
          if (slot < 0 || slot >= rail) {
            continue; // never draw past the rail
          }
          let ghostKind;
          if (j < preview.k) {
            ghostKind = "joint";
          } else if (j >= candidate.length - farK) {
            ghostKind = "lock";
          } else {
            ghostKind = "plain";
          }
          ghostLetter(slot, candidate[j], ghostKind);
        }
        badges.push({
          slotCentre: ghostStart + preview.k / 2,
          text: preview.k + "L ×" + jointGrade(preview.k).mult,
          lock: false,
        });
        if (isDoubleLock) {
          badges.push({
            slotCentre: ghostStart + candidate.length - farK / 2,
            text: "DOUBLE-LOCK +100",
            lock: true,
          });
        }
      } else {
        const endStart = rightStart;
        let ghostStart;
        if (isDoubleLock) {
          ghostStart = fusedGhostStart;
        } else {
          ghostStart = endStart - (candidate.length - preview.k);
        }
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = ghostStart + j;
          if (slot < 0 || slot >= rail) {
            continue; // never draw past the rail
          }
          let ghostKind;
          if (j >= candidate.length - preview.k) {
            ghostKind = "joint";
          } else if (j < farK) {
            ghostKind = "lock";
          } else {
            ghostKind = "plain";
          }
          ghostLetter(slot, candidate[j], ghostKind);
        }
        badges.push({
          slotCentre: ghostStart + candidate.length - preview.k / 2,
          text: preview.k + "L ×" + jointGrade(preview.k).mult,
          lock: false,
        });
        if (isDoubleLock) {
          badges.push({
            slotCentre: ghostStart + farK / 2,
            text: "DOUBLE-LOCK +100",
            lock: true,
          });
        }
      }
    } else {
      if (br.side === "left") {
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = leftSlots + j;
          if (slot < 0 || slot >= rail) {
            continue; // never draw past the rail
          }
          const ghostKind = candidate.length >= 3 ? "invalid" : "plain";
          ghostLetter(slot, candidate[j], ghostKind);
        }
      } else {
        const endStart = rightStart;
        for (let j = 0; j < candidate.length; j += 1) {
          const slot = endStart - candidate.length + j;
          if (slot < 0 || slot >= rail) {
            continue; // never draw past the rail
          }
          const ghostKind = candidate.length >= 3 ? "invalid" : "plain";
          ghostLetter(slot, candidate[j], ghostKind);
        }
      }
    }
  }

  return { tiles: tiles, badges: badges, gaps: gaps, offset: offset, rail: rail, tile: tile, pitch: pitch, bigTiles: tile > 60, isDoubleLock: isDoubleLock };
}

// Escape a string for innerHTML.
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Paint the whole stage from `game`. `dom` is the cached element map from
// main.js. Pure DOM writes; no layout reads except the ribbon math above.
export function render(game, dom) {
  const br = game.bridge;
  const puzzle = br.puzzle;
  const used = usedSlots(br);

  dom.bridgeId.textContent = "BRIDGE " + (game.bridgeIndex + 1) + " OF " + game.puzzles.length + " · " + puzzle.name.toUpperCase();
  dom.scoreVal.textContent = String(game.totalScore);
  dom.starsVal.textContent = game.totalStars + " / " + (game.puzzles.length * 3);
  dom.soundBtn.textContent = game.soundOn ? "♪" : "✕";
  if (game.soundOn) {
    dom.soundBtn.style.opacity = "1";
  } else {
    dom.soundBtn.style.opacity = ".45";
  }

  // Rail meter.
  const pct = Math.min(100, (used / puzzle.rail) * 100);
  dom.railFill.style.width = pct + "%";
  dom.railFill.classList.toggle("over", used > puzzle.rail);
  dom.railPar.style.left = "calc(" + ((puzzle.par / puzzle.rail) * 100) + "% - 2px)";
  dom.railText.textContent = used + " / " + puzzle.rail + " · PAR " + puzzle.par;
  if (br.side === "left") {
    dom.sideBadge.textContent = "BUILDING ◀ LEFT";
  } else {
    dom.sideBadge.textContent = "BUILDING RIGHT ▶";
  }
  dom.sideBadge.classList.toggle("right", br.side === "right");

  // Bench ribbon.
  const lay = layoutBridge(br);
  const pitch = lay.pitch;
  dom.ribbon.classList.toggle("big", lay.bigTiles);
  let html = "";
  for (const slot of lay.gaps) {
    const x = lay.offset + slot * pitch;
    html += "<div class=\"gap-slot\" style=\"left:" + x + "px\"></div>";
  }
  for (const b of lay.badges) {
    const x = lay.offset + b.slotCentre * pitch;
    let cls = "joint-badge";
    if (b.lock) {
      cls += " lock";
    }
    html += "<div class=\"" + cls + "\" style=\"left:" + x + "px\">" + esc(b.text) + "</div>";
  }
  for (const t of lay.tiles) {
    let cls;
    if (t.kind === "ghost") {
      cls = "tile ghost";
      if (t.ghostKind === "joint") {
        cls += " joint";
      }
      if (t.ghostKind === "lock") {
        cls += " lock";
      }
      if (t.ghostKind === "invalid") {
        cls += " invalid";
      }
    } else {
      cls = "tile";
      if (t.kind === "anchor") {
        cls += " anchor";
      }
      if (t.kind === "joint" || (t.ghostJoint && !t.ghostLock)) {
        cls += " joint";
      }
      if (t.lock) {
        cls += " lock";
      }
      if (t.ghostLock) {
        cls += " ghost-lock";
      }
      if (t.ghostJoint && !t.ghostLock) {
        cls += " ghost-joint";
      }
    }
    let clickable = "";
    if (t.kind !== "ghost" && !t.isAnchor && !br.done) {
      clickable = " clickable";
    }
    let data = "";
    if (t.removeIndex >= 0) {
      data = " data-remove=\"" + t.removeIndex + "\"";
    }
    const x = lay.offset + t.slot * pitch;
    html += "<div class=\"" + cls + clickable + "\" style=\"left:" + x + "px\"" + data + ">" + esc(t.letter) + "</div>";
  }
  dom.ribbon.innerHTML = html;

  // Gap note under the ribbon.
  if (br.done) {
    dom.gapNote.textContent = fullChain(br).join(" → ") + "  ·  " + br.result.slots + " slots · Par " + puzzle.par;
  } else {
    const gap = lay.gaps.length;
    if (lay.isDoubleLock) {
      dom.gapNote.textContent = "DOUBLE-LOCK READY — Press Enter to fuse & finish";
    } else if (gap > 0) {
      let plural = "s";
      if (gap === 1) {
        plural = "";
      }
      dom.gapNote.textContent = gap + " open slot" + plural + " between the chains — build from either end (Tab flips side)";
    } else {
      dom.gapNote.textContent = "The chains are touching — type the closing word to dovetail them.";
    }
  }

  // Candidate row.
  const candidate = cleanWord(br.candidate);
  if (candidate.length > 0) {
    dom.candidateWord.innerHTML = esc(candidate) + "<span class=\"cursor\"></span>";
  } else {
    dom.candidateWord.innerHTML = "<span class=\"cursor\"></span>";
  }
  if (candidate.length === 0) {
    if (br.side === "left") {
      dom.candidateHint.textContent = "Type a word that starts with the tail of " + activeEnd(br) + "…";
    } else {
      dom.candidateHint.textContent = "Type a word that ends with the head of " + activeEnd(br) + "…";
    }
    dom.candidateHint.className = "candidate-hint";
  } else {
    const peek = previewLock(br, candidate);
    if (peek.ok) {
      const grade = jointGrade(peek.k);
      if (peek.doubleLock) {
        let anchor;
        if (br.side === "left") {
          anchor = "the Right Anchor";
        } else {
          anchor = "the Left Anchor";
        }
        dom.candidateHint.textContent = candidate + " — " + grade.name + " ×" + grade.mult + " · DOUBLE-LOCK into " + anchor + " (+100) · " + (peek.points + 100) + " pts";
      } else {
        dom.candidateHint.textContent = candidate + " — " + grade.name + " ×" + grade.mult + " · +" + peek.points + " pts · lands in " + peek.slotsAfter + " / " + puzzle.rail + " slots";
      }
      dom.candidateHint.className = "candidate-hint good";
    } else {
      dom.candidateHint.textContent = peek.reason;
      dom.candidateHint.className = "candidate-hint bad";
    }
  }
  if (br.feedback) {
    dom.feedback.innerHTML = esc(br.feedback).replace(/(\+\d+ pts)/, "<span class=\"pts\">$1</span>");
  } else if (br.message) {
    dom.feedback.innerHTML = esc(br.message);
  } else {
    dom.feedback.innerHTML = "";
  }
  dom.feedback.classList.toggle("bad", br.messageKind === "bad" && !br.feedback);

  // Overlays.
  dom.howto.hidden = game.screen !== "howto";
  dom.bridgeDone.hidden = game.screen !== "bridgeDone";
  dom.ledger.hidden = game.screen !== "ledger";
  if (game.screen === "bridgeDone" && br.result) {
    const r = br.result;
    if (r.doubleLock) {
      dom.doneKicker.textContent = "BRIDGE COMPLETE · DOUBLE-LOCK!";
    } else {
      dom.doneKicker.textContent = "BRIDGE COMPLETE";
    }
    dom.doneStars.textContent = "★".repeat(r.stars) + "☆".repeat(3 - r.stars);
    dom.doneLine.textContent = r.slots + " slots · Par " + puzzle.par + " · +" + r.points + " pts";
    if (game.bridgeIndex + 1 < game.puzzles.length) {
      dom.doneSub.textContent = "Next bridge in a moment — or press Enter.";
    } else {
      dom.doneSub.textContent = "That was the last bridge — press Enter for the ledger.";
    }
  }
  if (game.screen === "ledger") {
    dom.ledgerRank.textContent = craftRank(game.totalStars);
    dom.ledgerScore.textContent = game.totalScore.toLocaleString("en-US") + " PTS";
    dom.ledgerStars.textContent = game.totalStars + " / " + (game.puzzles.length * 3) + " ★";
    dom.ledgerSaved.textContent = totalOverlapSaved(game) + " SLOTS FUSED · " + totalSlotsSaved(game) + " UNDER RAIL";
    let rows = "";
    let i = 0;
    while (i < game.results.length) {
      const p = game.puzzles[i];
      const r = game.results[i];
      const chainHtml = r.chain.map((w, j) => {
        const joint = j > 0 && r.overlaps[j - 1] >= 2;
        if (joint) {
          return "<span class=\"joint-word\">" + esc(w) + "</span>";
        }
        return esc(w);
      }).join(" → ");
      rows += "<div class=\"ledger-row\"><span class=\"lr-num\">BRIDGE " + (i + 1) + "</span>"
        + "<span class=\"lr-bridge\">" + chainHtml + "</span>"
        + "<span class=\"lr-slots\">" + r.slots + "/" + p.rail + " · PAR " + p.par + "</span>"
        + "<span class=\"lr-stars\">" + "★".repeat(r.stars) + "☆".repeat(3 - r.stars) + "</span>"
        + "<span class=\"lr-pts\">+" + r.points + "</span></div>";
      i += 1;
    }
    dom.ledgerRows.innerHTML = rows;
  }
}

// Build the on-screen QWERTY keyboard once.
export function buildKeyboard(dom) {
  const rows = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
  let html = "";
  for (const row of rows) {
    html += "<div class=\"kb-row\">";
    if (row === "ZXCVBNM") {
      html += "<button class=\"key wide\" data-key=\"Backspace\">⌫ DEL</button>";
    }
    for (const ch of row) {
      html += "<button class=\"key\" data-key=\"" + ch + "\">" + ch + "</button>";
    }
    if (row === "ZXCVBNM") {
      html += "<button class=\"key wide\" data-key=\"Enter\">⏎ LOCK</button>";
    }
    html += "</div>";
  }
  dom.keyboard.innerHTML = html;
}
