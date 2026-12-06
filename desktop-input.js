/*
 * Desktop controls for Zoran Shooter.
 * Mouse look, left click to fire, right click to move forward, the wheel
 * to change weapons, and Space to use. Phone motion does not read this.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ZoranInput = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PITCH_LIMIT = 0.55;
  const LOOK_SCALE = 0.0022;
  const WHEEL_DEBOUNCE_MS = 160;

  function finite(n) {
    return typeof n === 'number' && Number.isFinite(n);
  }

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  /**
   * Pointer-lock deltas. X turns (positive movementX looks right, which is
   * negative yaw). Y looks up and down. invertY flips only the vertical.
   * Pitch stays inside ±PITCH_LIMIT.
   */
  function applyMouseLook(view, dx, dy, sens, invertY) {
    const src = view || {};
    const scale = LOOK_SCALE * (finite(sens) ? sens : 1);
    const ySign = invertY ? -1 : 1;
    return {
      yaw: (src.yaw || 0) - (finite(dx) ? dx : 0) * scale,
      pitch: clamp((src.pitch || 0) - (finite(dy) ? dy : 0) * scale * ySign, -PITCH_LIMIT, PITCH_LIMIT)
    };
  }

  /**
   * WASD and the arrow keys, plus right-click held forward, plus the
   * optional on-screen move buttons (moveHold is +1, -1, or 0).
   */
  function movementAxes(input) {
    const src = input || {};
    let forward = 0;
    let strafe = 0;
    if (src.w || src.up || src.rightHeld) forward += 1;
    if (src.s || src.down) forward -= 1;
    if (src.d) strafe += 1;
    if (src.a) strafe -= 1;
    if (src.moveHold === 1 || src.moveHold === -1) forward += src.moveHold;
    return { forward: forward, strafe: strafe };
  }

  function isUseKey(code) {
    return code === 'Space' || code === 'KeyE' || code === 'KeyF';
  }

  function isFireHeld(input) {
    const src = input || {};
    return !!(src.mouseLeft || src.touchFire);
  }

  function cycleOwned(current, owned, dir) {
    const list = owned || [];
    const n = list.length;
    if (!n) return current || 0;
    const step = dir >= 0 ? 1 : -1;
    let next = finite(current) ? current : 0;
    for (let i = 0; i < n; i++) {
      next = (next + step + n) % n;
      if (list[next]) return next;
    }
    return finite(current) ? current : 0;
  }

  /**
   * One wheel notch changes weapon. Further notches inside the debounce
   * window are ignored so a trackpad does not skip the whole belt.
   * Positive deltaY selects the next owned weapon.
   */
  function wheelWeapon(state, deltaY, now) {
    const src = state || {};
    const weapon = finite(src.weapon) ? src.weapon : 0;
    const owned = src.owned || [];
    const last = finite(src.wheelAt) ? src.wheelAt : null;
    if (!finite(deltaY) || deltaY === 0) {
      return { weapon: weapon, wheelAt: last, changed: false };
    }
    if (last != null && finite(now) && now - last < WHEEL_DEBOUNCE_MS) {
      return { weapon: weapon, wheelAt: last, changed: false };
    }
    const dir = deltaY > 0 ? 1 : -1;
    const next = cycleOwned(weapon, owned, dir);
    return {
      weapon: next,
      wheelAt: finite(now) ? now : last,
      changed: next !== weapon
    };
  }

  return {
    PITCH_LIMIT: PITCH_LIMIT,
    LOOK_SCALE: LOOK_SCALE,
    WHEEL_DEBOUNCE_MS: WHEEL_DEBOUNCE_MS,
    applyMouseLook: applyMouseLook,
    movementAxes: movementAxes,
    isUseKey: isUseKey,
    isFireHeld: isFireHeld,
    cycleOwned: cycleOwned,
    wheelWeapon: wheelWeapon
  };
});
