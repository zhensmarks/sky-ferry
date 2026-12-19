// Keyboard and mouse: the stick, the throttle lever, the flap handle and restart.
// Held keys are tracked so the flight model reads an analogue-ish demand each tick.

const KEY_MAP = {
  KeyW: 'pitchUp',
  ArrowUp: 'pitchUp',
  KeyS: 'pitchDown',
  ArrowDown: 'pitchDown',
  KeyA: 'rollLeft',
  ArrowLeft: 'rollLeft',
  KeyD: 'rollRight',
  ArrowRight: 'rollRight',
  KeyQ: 'rudderLeft',
  KeyE: 'rudderRight',
  ShiftLeft: 'throttleUp',
  ShiftRight: 'throttleUp',
  ControlLeft: 'throttleDown',
  ControlRight: 'throttleDown',
  Space: 'flaps',
  KeyR: 'restart',
  Enter: 'confirm',
  KeyP: 'pause',
};

export function createInput(target = window) {
  const held = new Set();
  const listeners = { restart: [], confirm: [], flaps: [], pause: [] };

  const onKeyDown = (event) => {
    const action = KEY_MAP[event.code];
    if (!action) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.code)) event.preventDefault();
    if (!held.has(action)) {
      if (action === 'restart') listeners.restart.forEach((fn) => fn());
      if (action === 'confirm') listeners.confirm.forEach((fn) => fn());
      if (action === 'pause') listeners.pause.forEach((fn) => fn());
    }
    if (action === 'flaps' && !held.has('flaps')) listeners.flaps.forEach((fn) => fn());
    held.add(action);
  };

  const onKeyUp = (event) => {
    const action = KEY_MAP[event.code];
    if (!action) return;
    held.delete(action);
  };

  const onBlur = () => held.clear();

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    held,
    isHeld(action) {
      return held.has(action);
    },
    /** The pilot's demand this tick: -1..1 on each axis, plus the throttle delta. */
    readDemand() {
      const axis = (positive, negative) => (held.has(positive) ? 1 : 0) - (held.has(negative) ? 1 : 0);
      return {
        pitch: axis('pitchUp', 'pitchDown'),
        roll: axis('rollRight', 'rollLeft'),
        rudder: axis('rudderRight', 'rudderLeft'),
        throttleDelta: (held.has('throttleUp') ? 1 : 0) - (held.has('throttleDown') ? 1 : 0),
      };
    },
    on(event, fn) {
      if (listeners[event]) listeners[event].push(fn);
      return () => {
        const list = listeners[event];
        if (!list) return;
        const index = list.indexOf(fn);
        if (index >= 0) list.splice(index, 1);
      };
    },
    clear() {
      held.clear();
    },
  };
}
