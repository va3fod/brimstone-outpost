/*
 * Sensor-trace harness for V3.1.
 * Synthetic devicemotion streams go through the real phone-motion controller,
 * then through the same view step the game loop uses (yaw += deltaYaw).
 * Run: node --test test/sensor-trace.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Z = require('../motion-controls.js');

const G = Z.GRAVITY;
const DEG = Math.PI / 180;
const DT = 1 / 60;

function make(extra) {
  return Z.createPhoneMotion(Object.assign({
    platform: 'android',
    joltSensitivity: Z.DEFAULT_TUNING.joltSensitivity,
    maxSpeed: Z.DEFAULT_TUNING.maxSpeed,
    glideTime: Z.DEFAULT_TUNING.glideTime,
    turnGain: Z.DEFAULT_TUNING.turnGain,
    aimGain: Z.DEFAULT_TUNING.aimGain,
    aimLimit: Z.DEFAULT_TUNING.aimLimit,
    speedPerMps: Z.DEFAULT_TUNING.speedPerMps,
    invertPitch: false,
    getScreenAngle: function () { return 0; }
  }, extra || {}));
}

function sample(up, rate, extra) {
  return Object.assign({
    accelerationIncludingGravity: { x: up.x, y: up.y, z: up.z },
    rotationRate: rate || { alpha: 0, beta: 0, gamma: 0 },
    platform: 'android',
    screenAngle: 0
  }, extra || {});
}

/**
 * One game frame: feed the sensor sample, step the controller, fold the
 * result into the view the same way the playing loop does.
 */
function playLoop(ctl, frames) {
  let view = { yaw: 0, pitch: 0, roll: 0, aimOffsetPitch: 0 };
  const rows = [];
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    ctl.feedSample(frame.sample, frame.t * 1000);
    const motion = ctl.step(frame.dt);
    view = Z.applyViewMotion(view, motion);
    const debug = ctl.getDebug();
    rows.push({
      t: frame.t,
      yaw: view.yaw,
      pitch: view.pitch,
      roll: view.roll,
      velF: motion.velF,
      drift: motion.drift || debug.drift || 'ok',
      bias: debug.biasDeg,
      ready: motion.ready
    });
  }
  return rows;
}

function frames(seconds, t0, sampleAt) {
  const n = Math.round(seconds / DT);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = t0 + i * DT;
    out.push({ t: t, dt: DT, sample: sampleAt(i, t) });
  }
  return out;
}

function rest(up, seconds, t0, extra) {
  return frames(seconds, t0, function () { return sample(up, null, extra); });
}

function yawDeg(rows, t0, t1) {
  let a = null;
  let b = null;
  for (let i = 0; i < rows.length; i++) {
    if (a == null && rows[i].t >= t0) a = rows[i].yaw;
    if (rows[i].t <= t1) b = rows[i].yaw;
  }
  if (a == null || b == null) return 0;
  return b - a;
}

function maxStepDeg(rows) {
  let max = 0;
  for (let i = 1; i < rows.length; i++) {
    max = Math.max(max, Math.abs(rows[i].yaw - rows[i - 1].yaw) / DEG);
  }
  return max;
}

const UP = { x: 0, y: G, z: 0 };

function constantBias(degPerSec, seconds, noisy) {
  let seed = 17;
  function rnd() {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) - 0.5;
  }
  return frames(seconds, 0, function () {
    let ax = 0;
    let ay = 0;
    let az = 0;
    let gx = 0;
    let gy = degPerSec;
    let gz = 0;
    if (noisy) {
      ax = rnd() * 3.2;
      ay = rnd() * 3.2;
      az = rnd() * 3.2;
      gx = rnd() * 10;
      gy = degPerSec + rnd() * 12;
      gz = rnd() * 10;
    }
    return sample(
      { x: ax, y: G + ay, z: az },
      { alpha: gx, beta: gy, gamma: gz }
    );
  });
}

test('play loop: a clean 60°/s vertical turn at the default gain matches today', () => {
  const ctl = make();
  const trace = [].concat(
    rest(UP, 0.35, 0),
    frames(0.5, 0.35, function () {
      return sample(UP, { alpha: 0, beta: 60, gamma: 0 });
    }),
    rest(UP, 0.4, 0.85)
  );
  const rows = playLoop(ctl, trace);
  const yaw = rows[rows.length - 1].yaw;
  const expected = 60 * 0.5 * Z.DEFAULT_TUNING.turnGain * DEG;
  assert.ok(Math.abs(yaw - expected) < expected * 0.08, `clean yaw ${yaw} vs ${expected}`);
  const coast = yawDeg(rows, 0.9, rows[rows.length - 1].t);
  assert.ok(Math.abs(coast) < 0.5 * DEG, `clean trace coasted ${(coast / DEG).toFixed(2)}°`);
});

test('a constant gyro bias of 0.5, 1.5, and 3 °/s settles instead of spinning forever', () => {
  for (const bias of [0.5, 1.5, 3]) {
    const rows = playLoop(make(), constantBias(bias, 10, false));
    const late = Math.abs(yawDeg(rows, 7, 10));
    assert.ok(late < 2 * DEG, `${bias}°/s bias drifted ${(late / DEG).toFixed(2)}° in the last 3s`);
  }
});

test('noisy sensors do not keep a 0.5–3 °/s bias from settling', () => {
  for (const bias of [0.5, 2, 3]) {
    const rows = playLoop(make(), constantBias(bias, 12, true));
    const late = Math.abs(yawDeg(rows, 9, 12));
    assert.ok(late < 4 * DEG, `noisy ${bias}°/s drifted ${(late / DEG).toFixed(2)}° over the last 3s (bias ${rows[rows.length - 1].bias.toFixed(2)})`);
  }
});

test('a bias above the old still-gate still stops turning the view', () => {
  const rows = playLoop(make(), constantBias(5, 8, false));
  const late = Math.abs(yawDeg(rows, 5.5, 8));
  assert.ok(late < 3 * DEG, `5°/s bias drifted ${(late / DEG).toFixed(2)}° after it should have been learned`);
});

test('a slow aim is not stored as bias, so holding still afterwards does not spin the long way back', () => {
  const turn = frames(1.45, 0, function () {
    return sample(UP, { alpha: 0, beta: 3, gamma: 0 });
  });
  const held = rest(UP, 2.5, 1.45);
  const rows = playLoop(make(), turn.concat(held));
  const during = rows[turn.length - 1].yaw;
  const expected = 3 * 1.1 * Z.DEFAULT_TUNING.turnGain * DEG;
  assert.ok(during > expected * 0.75, `slow turn only reached ${(during / DEG).toFixed(1)}°, expected about ${(expected / DEG).toFixed(1)}°`);
  const after = rows[rows.length - 1].yaw - during;
  assert.ok(Math.abs(after) < 3 * DEG, `view reversed ${(after / DEG).toFixed(2)}° after the phone was held still`);
});

test('heading stays continuous through 0/360 and ±180, with no step the long way around', () => {
  const rows = playLoop(make({ turnGain: 1 }), frames(8, 0, function () {
    return sample(UP, { alpha: 0, beta: 90, gamma: 0 });
  }));
  const end = rows[rows.length - 1].yaw / DEG;
  assert.ok(Math.abs(end - 720) < 12, `three turns ended at ${end}°`);
  const step = maxStepDeg(rows);
  assert.ok(step < 3, `a frame jumped ${step.toFixed(2)}°`);
  let backward = 0;
  for (let i = 1; i < rows.length; i++) {
    if (rows[i].yaw < rows[i - 1].yaw - 1e-6) backward++;
  }
  assert.equal(backward, 0);
});

test('screen orientation changes and a 45° grip do not add a yaw jump', () => {
  const up45 = { x: -Math.sin(Math.PI / 4) * G, y: Math.cos(Math.PI / 4) * G, z: 0 };
  const angles = [0, 90, 45, 270, 0];
  const rows = playLoop(make({ turnGain: 2 }), frames(2, 0, function (i) {
    const screen = angles[Math.min(angles.length - 1, Math.floor(i / 24))];
    const rate = 40;
    return sample(up45, {
      alpha: up45.x / G * rate,
      beta: up45.y / G * rate,
      gamma: 0
    }, { screenAngle: screen });
  }));
  assert.ok(maxStepDeg(rows) < 2.5, `orientation change stepped ${maxStepDeg(rows).toFixed(2)}°`);
  const expected = 40 * 2 * 2 * DEG;
  assert.ok(Math.abs(rows[rows.length - 1].yaw - expected) < expected * 0.12);
});

test('a linear jolt does not tilt gravity enough to turn a screen twist into yaw', () => {
  const ctl = make();
  const trace = [].concat(
    rest(UP, 0.4, 0),
    frames(0.7, 0.4, function () {
      return sample(
        { x: 0, y: G, z: 4.5 },
        { alpha: 0, beta: 0, gamma: 35 }
      );
    })
  );
  const rows = playLoop(ctl, trace);
  const yaw = Math.abs(rows[rows.length - 1].yaw);
  assert.ok(yaw < 2.5 * DEG, `jolt plus screen twist yawed ${(yaw / DEG).toFixed(2)}°`);
});

test('rotationRate in radians is not treated as degrees', () => {
  const rows = playLoop(make(), physicalTrace({
    order: 'chrome',
    unit: 'rad',
    sign: 1
  }));
  const yaw = yawDuringManeuver(rows);
  const expected = 0.8 * 0.6 * Z.DEFAULT_TUNING.turnGain;
  assert.ok(Math.abs(yaw - expected) < expected * 0.35, `rad/s yaw ${yaw} vs ${expected}`);
});

test('spec alpha/beta/gamma order still yaws the same way as Chrome once the grip moves', () => {
  const rows = playLoop(make(), physicalTrace({
    order: 'spec',
    unit: 'deg',
    sign: 1
  }));
  const yaw = yawDuringManeuver(rows);
  const expected = 0.8 * 0.6 * Z.DEFAULT_TUNING.turnGain;
  assert.ok(yaw > expected * 0.65, `spec-order yaw ${yaw} vs ${expected}`);
});

test('a fully negated gyro is turned back around so a left rotation stays a left turn', () => {
  const rows = playLoop(make(), physicalTrace({
    order: 'chrome',
    unit: 'deg',
    sign: -1
  }));
  const yaw = yawDuringManeuver(rows);
  const expected = 0.8 * 0.6 * Z.DEFAULT_TUNING.turnGain;
  assert.ok(yaw > expected * 0.65, `negated gyro yaw ${yaw} vs ${expected} (negative means the long way around)`);
});

test('chrome degrees with the default sign is unchanged by convention detection', () => {
  const rows = playLoop(make(), physicalTrace({
    order: 'chrome',
    unit: 'deg',
    sign: 1
  }));
  const yaw = yawDuringManeuver(rows);
  const expected = 0.8 * 0.6 * Z.DEFAULT_TUNING.turnGain;
  assert.ok(Math.abs(yaw - expected) < expected * 0.2, `chrome yaw ${yaw} vs ${expected}`);
});

/**
 * Pitch the phone so the accel and the gyro can be compared, hold, then
 * yaw about the upright axis. `sign` -1 means the browser negated every
 * gyro axis. Spec order stores x on beta, y on gamma, z on alpha.
 * The yaw maneuver starts at t = 0.3 + 0.35 + 0.25 seconds.
 */
function physicalTrace(encoding) {
  const pitchRate = 1.0;
  const pitchTime = 0.35;
  const yawRate = 0.8;
  const yawTime = 0.6;
  let up = { x: UP.x, y: UP.y, z: UP.z };
  let t = 0;
  const out = [];
  function push(seconds, omega) {
    const n = Math.round(seconds / DT);
    for (let i = 0; i < n; i++) {
      if (omega) up = Z.rotateWorldVector(up, omega, DT);
      out.push({
        t: t,
        dt: DT,
        sample: sample(up, encodeRate(omega, encoding))
      });
      t += DT;
    }
  }
  push(0.3, null);
  push(pitchTime, { x: pitchRate, y: 0, z: 0 });
  push(0.25, null);
  push(yawTime, { x: 0, y: yawRate, z: 0 });
  return out;
}

function encodeRate(omega, encoding) {
  const o = omega || { x: 0, y: 0, z: 0 };
  const sign = encoding.sign;
  const toUnit = encoding.unit === 'rad' ? 1 : 180 / Math.PI;
  const x = sign * o.x * toUnit;
  const y = sign * o.y * toUnit;
  const z = sign * o.z * toUnit;
  if (encoding.order === 'spec') return { alpha: z, beta: x, gamma: y };
  return { alpha: x, beta: y, gamma: z };
}

function yawDuringManeuver(rows) {
  const start = 0.3 + 0.35 + 0.25;
  return yawDeg(rows, start, start + 0.6);
}

test('a bias far outside the normal range pauses for a still hold instead of spinning on', () => {
  const rows = playLoop(make(), constantBias(15, 7, false));
  const late = Math.abs(yawDeg(rows, 5.2, 7));
  assert.ok(late < 4 * DEG, `out-of-range bias still turned ${(late / DEG).toFixed(2)}°`);
  assert.equal(rows[rows.length - 1].drift, 'hold');
});

test('auto-calibration on deploy learns a bias while the view stays still', () => {
  const ctl = make();
  assert.equal(typeof ctl.beginAutoCal, 'function');
  ctl.beginAutoCal();
  const rows = playLoop(ctl, constantBias(2, 3, false));
  const opening = Math.abs(yawDeg(rows, 0, 1));
  assert.ok(opening < 2 * DEG, `moved ${(opening / DEG).toFixed(2)}° during the 1s hold`);
  const late = Math.abs(yawDeg(rows, 1.4, 3));
  assert.ok(late < 2 * DEG, `drifted ${(late / DEG).toFixed(2)}° after calibration`);
});

test('recenter heading stops a latched spin without throwing the aim away', () => {
  const ctl = make();
  const rowsBefore = playLoop(ctl, frames(1.2, 0, function () {
    return sample(UP, { alpha: 0, beta: 2, gamma: 0 });
  }));
  const aim = rowsBefore[rowsBefore.length - 1].pitch;
  ctl.recenterHeading();
  const after = playLoop(ctl, rest(UP, 1.2, 2));
  const spun = Math.abs(after[after.length - 1].yaw - after[0].yaw);
  assert.ok(spun < 2 * DEG, `recenter left a spin of ${(spun / DEG).toFixed(2)}°`);
  assert.ok(Math.abs(after[after.length - 1].pitch - aim) < 5 * DEG);
});

test('sensor log keeps about ten seconds and names the bias and drift state', () => {
  const ctl = make();
  playLoop(ctl, constantBias(1, 3, false));
  const log = ctl.getSensorLog();
  assert.equal(typeof log, 'string');
  const parsed = JSON.parse(log);
  assert.ok(parsed.n > 60 && parsed.n < 800);
  assert.ok(Array.isArray(parsed.s) && parsed.s.length === parsed.n);
  assert.ok(parsed.bias);
  assert.ok(parsed.drift);
  const span = parsed.s[parsed.s.length - 1][0] - parsed.s[0][0];
  assert.ok(span > 2 && span < 11);
});
