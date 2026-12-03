// Keyboard and mouse input: arrows/WASD to drive, Space to drift (and to
// confirm on menus), P to pause, M to mute. The pointer steers toward a
// point on the track and holding the button is the throttle, so the mouse
// alone can drive the car.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_DRIFT = 8;

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyM: ACTION_MUTE,
};

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerHeld = false;
  let pointerSeen = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    const action = KEY_ACTIONS[event.code];
    if (action) {
      queued |= action;
      event.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    pointerX = event.clientX - rect.left;
    pointerY = event.clientY - rect.top;
    pointerSeen = true;
  }

  function onPointerDown(event) {
    onPointerMove(event);
    pointerHeld = true;
    queued |= ACTION_CONFIRM;
  }

  function onPointerUp() {
    pointerHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  const axis = (neg, pos) => (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);

  return {
    /** Actions pressed since the last read, as a bitmask. */
    takeActions() {
      const out = queued;
      queued = 0;
      return out;
    },
    /** Steering -1..1 and throttle/brake from keys or the pointer. */
    drive() {
      const steerKeys = axis('ArrowLeft', 'ArrowRight') + axis('KeyA', 'KeyD');
      const throttle = keys.has('ArrowUp') || keys.has('KeyW') || pointerHeld;
      const brake = keys.has('ArrowDown') || keys.has('KeyS');
      const drift = keys.has('Space');
      return {
        steerKeys: Math.max(-1, Math.min(1, steerKeys)),
        throttle,
        brake,
        drift,
        pointer: pointerSeen && !keys.has('ArrowLeft') && !keys.has('ArrowRight') && !keys.has('KeyA') && !keys.has('KeyD'),
        pointerX,
        pointerY,
      };
    },
    pointerHeld() {
      return pointerHeld;
    },
  };
}
