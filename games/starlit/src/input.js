// input.js — keyboard and mouse for STARLIT SURVEY: WASD/arrows thrust, SPACE
// surveys and drills, L lands and lifts off, M toggles the chart, clicks jump,
// trade and drive. Translates raw events into the per-tick input sim.js consumes.

/** Attach listeners to the canvas and window; returns the live input tracker. */
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, down: false },
    clickQueue: [],
    pressedQueue: new Set(),
  };
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat) input.pressedQueue.add(e.code);
    input.keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  const toGame = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toGame(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGame(e);
    input.mouse.down = true;
    input.clickQueue.push(p);
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  return input;
}

/** Was a key pressed since the last tick (edge trigger)? Consumes the press. */
export function consumePress(input, code) {
  if (!input.pressedQueue.has(code)) return false;
  input.pressedQueue.delete(code);
  return true;
}

/** The next queued click, or null. Consumes it. */
export function consumeClick(input) {
  return input.clickQueue.length > 0 ? input.clickQueue.shift() : null;
}

/** Thrust vector from WASD / arrow keys, each axis -1..1. */
export function thrustVector(input) {
  const k = input.keys;
  return {
    x: (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
    y: (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0),
  };
}

/** Surface drive direction from A/D or arrow keys. */
export function driveVector(input) {
  const k = input.keys;
  return (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
}
