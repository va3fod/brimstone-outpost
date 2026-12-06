/*
 * Desktop input mapping. Phone motion is not involved.
 * Run: node --test test/desktop-input.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Input = require('../desktop-input.js');

function near(actual, expected, eps) {
  assert.ok(Math.abs(actual - expected) <= eps, `expected ${expected} ± ${eps}, got ${actual}`);
}

test('mouse X turns and mouse Y looks, and pitch stays clamped', () => {
  const sens = 1;
  const step = Input.LOOK_SCALE * sens;
  let view = { yaw: 0, pitch: 0 };
  view = Input.applyMouseLook(view, 10, -4, sens, false);
  near(view.yaw, -10 * step, 1e-12);
  near(view.pitch, 4 * step, 1e-12);

  view = Input.applyMouseLook(view, -10, 4, sens, false);
  near(view.yaw, 0, 1e-12);
  near(view.pitch, 0, 1e-12);

  const down = Input.applyMouseLook({ yaw: 0, pitch: 0 }, 0, 100000, sens, false);
  near(down.pitch, -Input.PITCH_LIMIT, 1e-12);
  const up = Input.applyMouseLook({ yaw: 0, pitch: 0 }, 0, -100000, sens, false);
  near(up.pitch, Input.PITCH_LIMIT, 1e-12);

  const inverted = Input.applyMouseLook({ yaw: 1, pitch: 0 }, 0, 10, 2, true);
  near(inverted.pitch, 10 * Input.LOOK_SCALE * 2, 1e-12);
  near(inverted.yaw, 1, 1e-12);
});

test('holding the right button moves forward and WASD still strafes', () => {
  const right = Input.movementAxes({ rightHeld: true });
  assert.deepEqual(right, { forward: 1, strafe: 0 });

  const wasd = Input.movementAxes({ w: true, a: true });
  assert.deepEqual(wasd, { forward: 1, strafe: -1 });

  const back = Input.movementAxes({ s: true, rightHeld: true });
  assert.deepEqual(back, { forward: 0, strafe: 0 });

  const arrows = Input.movementAxes({ up: true, d: true });
  assert.deepEqual(arrows, { forward: 1, strafe: 1 });

  const pad = Input.movementAxes({ moveHold: -1 });
  assert.deepEqual(pad, { forward: -1, strafe: 0 });

  assert.deepEqual(Input.movementAxes({}), { forward: 0, strafe: 0 });
});

test('the wheel cycles owned weapons and ignores a second notch inside the debounce', () => {
  const owned = [true, true, false, true, false];
  const first = Input.wheelWeapon({ weapon: 0, owned: owned, wheelAt: null }, 100, 1000);
  assert.equal(first.changed, true);
  assert.equal(first.weapon, 1);

  const burst = Input.wheelWeapon({ weapon: first.weapon, owned: owned, wheelAt: first.wheelAt }, 100, 1000 + 40);
  assert.equal(burst.changed, false);
  assert.equal(burst.weapon, 1);

  const later = Input.wheelWeapon({
    weapon: burst.weapon,
    owned: owned,
    wheelAt: burst.wheelAt
  }, 100, 1000 + Input.WHEEL_DEBOUNCE_MS);
  assert.equal(later.changed, true);
  assert.equal(later.weapon, 3);

  const back = Input.wheelWeapon({ weapon: 3, owned: owned, wheelAt: null }, -50, 5000);
  assert.equal(back.weapon, 1);
});

test('Space uses, E and F still use, and fire is the left button not Space', () => {
  assert.equal(Input.isUseKey('Space'), true);
  assert.equal(Input.isUseKey('KeyE'), true);
  assert.equal(Input.isUseKey('KeyF'), true);
  assert.equal(Input.isUseKey('KeyW'), false);

  assert.equal(Input.isFireHeld({ mouseLeft: true }), true);
  assert.equal(Input.isFireHeld({ touchFire: true }), true);
  assert.equal(Input.isFireHeld({ mouseLeft: false, space: true }), false);
});

test('the shipped page maps Space to use and right-click to forward', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /desktop-input\.js/);
  assert.match(html, /Input\.applyMouseLook/);
  assert.match(html, /Input\.movementAxes/);
  assert.match(html, /Input\.wheelWeapon/);
  assert.match(html, /Input\.isUseKey/);
  assert.match(html, /Input\.isFireHeld/);
  assert.match(html, /contextmenu/);
  assert.equal(html.includes("keys['Space']"), false);
});
