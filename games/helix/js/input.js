// Keyboard and mouse across all three view scales. Held keys give a steering direction; one-shot
// presses (confirm, pause, shortcut, mode switches, mute) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted twice. Pointer
// position is reported in field coordinates (1280x480), so clicks land on the world they point at.

const ACTION_CONFIRM = 1;
const ACTION_PAUSE = 2;
const ACTION_SHORTCUT = 4;
const ACTION_MODE_FLIGHT = 8;
const ACTION_MODE_CHART = 16;
const ACTION_MODE_SURFACE = 32;
const ACTION_MUTE = 64;

const KEY_LEFT = ['ArrowLeft', 'KeyA'];
const KEY_RIGHT = ['ArrowRight', 'KeyD'];
const KEY_UP = ['ArrowUp', 'KeyW'];
const KEY_DOWN = ['ArrowDown', 'KeyS'];
const KEY_CONFIRM = ['Space', 'Enter'];
const KEY_PAUSE = ['KeyP', 'Escape'];
const KEY_SHORTCUT = ['KeyR', 'KeyC'];
const KEY_MUTE = ['KeyM'];

/** One-shot key codes, in the order the handler checks them. */
const ONE_SHOT_KEYS = [
  { codes: KEY_CONFIRM, flag: ACTION_CONFIRM },
  { codes: KEY_PAUSE, flag: ACTION_PAUSE },
  { codes: KEY_SHORTCUT, flag: ACTION_SHORTCUT },
  { codes: ['Digit1'], flag: ACTION_MODE_FLIGHT },
  { codes: ['Digit2'], flag: ACTION_MODE_CHART },
  { codes: ['Digit3'], flag: ACTION_MODE_SURFACE },
  { codes: KEY_MUTE, flag: ACTION_MUTE },
];

/** Held-key codes, each with the field it drives. */
const HELD_KEYS = [
  { codes: KEY_LEFT, field: 'left' },
  { codes: KEY_RIGHT, field: 'right' },
  { codes: KEY_UP, field: 'up' },
  { codes: KEY_DOWN, field: 'down' },
];

/** One input controller for the whole game. Attach it to the canvas. */
class InputController {
  constructor(canvas) {
    this.canvas = canvas;
    this.actions = 0;
    this.click = null;
    this.drillHeld = false;
    this.left = false;
    this.right = false;
    this.up = false;
    this.down = false;
    this.mouse = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };
    const self = this;
    window.addEventListener('keydown', (event) => {
      for (const held of HELD_KEYS) {
        if (held.codes.includes(event.code)) {
          self[held.field] = true;
          event.preventDefault();
          return;
        }
      }
      for (const shot of ONE_SHOT_KEYS) {
        if (shot.codes.includes(event.code)) {
          if (!event.repeat) self.actions |= shot.flag;
          event.preventDefault();
          return;
        }
      }
    });
    window.addEventListener('keyup', (event) => {
      for (const held of HELD_KEYS) {
        if (held.codes.includes(event.code)) self[held.field] = false;
      }
    });
    // A key released while the tab is hidden never sends keyup: let go of everything on blur.
    window.addEventListener('blur', () => {
      self.left = false;
      self.right = false;
      self.up = false;
      self.down = false;
    });
    canvas.addEventListener('pointermove', (event) => {
      const p = self.toField(event.clientX, event.clientY);
      self.mouse.x = p.x;
      self.mouse.y = p.y;
      self.mouse.inside = true;
    });
    canvas.addEventListener('pointerdown', (event) => {
      const p = self.toField(event.clientX, event.clientY);
      self.mouse.x = p.x;
      self.mouse.y = p.y;
      self.mouse.inside = true;
      self.click = { x: p.x, y: p.y };
      self.actions |= ACTION_CONFIRM;
      self.drillHeld = true;
    });
    window.addEventListener('pointerup', () => {
      self.drillHeld = false;
    });
    canvas.addEventListener('pointerleave', () => {
      self.mouse.inside = false;
    });
  }
  /** Convert a client point to field coordinates (the canvas letterboxes the 1280x480 field). */
  toField(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (clientX - rect.left - ox) / scale,
      y: (clientY - rect.top - oy) / scale,
    };
  }
  /** Steering: -1/0/1 on each axis (left/right, up/down). */
  steer() {
    const x = (this.right ? 1 : 0) - (this.left ? 1 : 0);
    const y = (this.down ? 1 : 0) - (this.up ? 1 : 0);
    return { x, y };
  }
  /** True while the drill is held (Down key or pointer held down). */
  drilling() {
    return this.down || this.drillHeld;
  }
  /** The one-shot presses since the last call, as ACTION_* flags. */
  takeActions() {
    const taken = this.actions;
    this.actions = 0;
    return taken;
  }
  /** The last pointer click in field coordinates, or null; consuming clears it. */
  takeClick() {
    const c = this.click;
    this.click = null;
    return c;
  }
}
