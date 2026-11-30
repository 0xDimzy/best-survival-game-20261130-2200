// Keyboard and pointer input. Held keys produce a movement vector; single presses
// (swing, gather, eat, cook, build, pause, confirm) are latched as bit flags and
// consumed once by the loop, so a press that lands between two frames is never lost
// and never counted twice. The mouse also aims the player: the character faces
// wherever the cursor is. Holding a key repeats nothing here — the loop reads the
// held state itself, and only the one-shot presses go through the latch.

// One-shot action flags, taken once by the loop.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_EAT_BERRY = 8;
export const ACTION_EAT_MEAL = 16;
export const ACTION_COOK = 32;
export const ACTION_BUILD_MENU = 64;
export const ACTION_EAT_MEAT = 256;
export const ACTION_RECIPE_1 = 0x1000;
export const ACTION_RECIPE_2 = 0x2000;
export const ACTION_RECIPE_3 = 0x4000;
export const ACTION_RECIPE_4 = 0x8000;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  let upHeld = false;
  let downHeld = false;
  let leftHeld = false;
  let rightHeld = false;
  let sprintHeld = false;
  let queued = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;

  function latch(action, event) {
    if (!event.repeat) queued |= action;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) upHeld = true;
    else if (DOWN.has(event.code)) downHeld = true;
    else if (LEFT.has(event.code)) leftHeld = true;
    else if (RIGHT.has(event.code)) rightHeld = true;
    else if (SPRINT.has(event.code)) sprintHeld = true;
    else if (CONFIRM.has(event.code)) latch(ACTION_CONFIRM, event);
    else if (PAUSE.has(event.code)) latch(ACTION_PAUSE, event);
    else if (event.code === 'KeyE') latch(ACTION_SWING, event);
    else if (event.code === 'KeyQ') latch(ACTION_EAT_BERRY, event);
    else if (event.code === 'KeyF') latch(ACTION_EAT_MEAL, event);
    else if (event.code === 'KeyC') latch(ACTION_COOK, event);
    else if (event.code === 'KeyB') latch(ACTION_BUILD_MENU, event);
    else if (event.code === 'KeyR') latch(ACTION_EAT_MEAT, event);
    else if (event.code === 'Digit1') latch(ACTION_RECIPE_1, event);
    else if (event.code === 'Digit2') latch(ACTION_RECIPE_2, event);
    else if (event.code === 'Digit3') latch(ACTION_RECIPE_3, event);
    else if (event.code === 'Digit4') latch(ACTION_RECIPE_4, event);
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) upHeld = false;
    else if (DOWN.has(event.code)) downHeld = false;
    else if (LEFT.has(event.code)) leftHeld = false;
    else if (RIGHT.has(event.code)) rightHeld = false;
    else if (SPRINT.has(event.code)) sprintHeld = false;
  });
  // A key let go while the tab is hidden never sends keyup: drop everything on blur.
  window.addEventListener('blur', () => {
    upHeld = false; downHeld = false; leftHeld = false; rightHeld = false; sprintHeld = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
  });
  canvas.addEventListener('pointerleave', () => { mouseSeen = false; });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseSeen = true;
    if (event.button === 0) queued |= ACTION_SWING | ACTION_CONFIRM;
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Movement vector from the held keys, normalised to length 1. */
    move() {
      const x = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
      const y = (downHeld ? 1 : 0) - (upHeld ? 1 : 0);
      const len = Math.hypot(x, y);
      return len === 0 ? { x: 0, y: 0 } : { x: x / len, y: y / len };
    },
    sprinting() { return sprintHeld; },
    /** Mouse position in CSS pixels, or null before the cursor has entered the canvas. */
    mouse() { return mouseSeen ? { x: mouseX, y: mouseY } : null; },
    /** The single presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = queued;
      queued = 0;
      return taken;
    },
  };
}
