/*
 * Synthetic sensor traces for the phone motion math.
 * Run: node --test test/motion-controls.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Z = require('../motion-controls.js');

const G = Z.GRAVITY;
const DEG = Math.PI / 180;

function near(actual, expected, eps, msg) {
  assert.ok(Math.abs(actual - expected) <= eps, msg || `expected ${expected} ± ${eps}, got ${actual}`);
}

function angleNear(actual, expected, eps) {
  const d = Math.atan2(Math.sin(actual - expected), Math.cos(actual - expected));
  assert.ok(Math.abs(d) <= eps, `angles ${actual} and ${expected} differ by ${d}`);
}

function upForClockwiseRoll(phi) {
  return { x: -Math.sin(phi) * G, y: Math.cos(phi) * G, z: 0 };
}

function upForPitch(theta) {
  return { x: 0, y: Math.cos(theta) * G, z: Math.sin(theta) * G };
}

const JOLT = {
  threshold: 4,
  quiet: 1.5,
  speedPerMps: 1,
  minSurge: 0.05,
  maxSurge: 0.5,
  minPeak: 0.04,
  settle: 0.05
};

function runJolt(samples, dt, params) {
  let state = Z.createJoltState();
  const impulses = [];
  const phases = [];
  for (let i = 0; i < samples.length; i++) {
    const stepped = Z.stepJolt(state, samples[i], dt, params || JOLT);
    state = stepped.state;
    phases.push(state.phase);
    if (stepped.impulse !== 0) impulses.push(stepped.impulse);
  }
  return { impulses, phases, state };
}

function pulse(value, seconds, dt) {
  const n = Math.round(seconds / dt);
  const out = [];
  for (let i = 0; i < n; i++) out.push(value);
  return out;
}

function zeros(seconds, dt) {
  return pulse(0, seconds, dt);
}

function coast(v0, seconds, dt, opts) {
  let v = v0;
  const trace = [v];
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    v = Z.integrateInertia(v, 0, dt, opts);
    trace.push(v);
  }
  return trace;
}

test('inertia: a jolt adds speed, coasting stops, and friction does not reverse it', () => {
  const opts = { maxSpeed: 1.5, glideTime: 1 };
  let v = Z.integrateInertia(0, 1, 0, opts);
  near(v, 1, 1e-9);
  const trace = coast(v, 1, 0.01, opts);
  near(trace[33], 0.5, 0.02);
  near(trace[trace.length - 1], 0, 1e-9);
  for (const sample of trace) assert.ok(sample >= -1e-9);
});

test('inertia: another forward impulse adds speed and a backward one can reverse it', () => {
  const opts = { maxSpeed: 1.5, glideTime: 2 };
  let v = Z.integrateInertia(0.4, 0.5, 0, opts);
  near(v, 0.9, 1e-9);
  v = Z.integrateInertia(0.8, -0.3, 0, opts);
  near(v, 0.5, 1e-9);
  v = Z.integrateInertia(0.4, -0.9, 0, opts);
  near(v, -0.5, 1e-9);
});

test('inertia: speed is capped and the same glide is frame-rate independent', () => {
  const opts = { maxSpeed: 1.2, glideTime: 1 };
  near(Z.integrateInertia(1, 0.8, 0, opts), 1.2, 1e-9);
  const a = coast(1.2, 0.4, 1 / 60, opts);
  const b = coast(1.2, 0.4, 1 / 30, opts);
  near(a[a.length - 1], b[b.length - 1], 1e-9);
  near(a[a.length - 1], 1.2 - 1.2 * 0.4, 1e-9);
});

test('jolt: a push produces one forward impulse and the stop is not a pull', () => {
  const dt = 1 / 60;
  const samples = [].concat(pulse(-8, 0.1, dt), pulse(14, 0.12, dt), zeros(0.2, dt));
  const { impulses } = runJolt(samples, dt);
  assert.equal(impulses.length, 1);
  near(impulses[0], 0.8, 0.02);
  assert.ok(impulses[0] > 0);
});

test('jolt: a pull produces backward motion', () => {
  const dt = 1 / 60;
  const samples = [].concat(pulse(8, 0.1, dt), pulse(-8, 0.1, dt), zeros(0.2, dt));
  const { impulses } = runJolt(samples, dt);
  assert.equal(impulses.length, 1);
  near(impulses[0], -0.8, 0.02);
});

test('jolt: a harder push produces a higher speed, at 30 Hz and at 60 Hz', () => {
  function peakN(accel, n, dt) {
    const samples = [].concat(new Array(n).fill(accel), new Array(n).fill(-accel), new Array(8).fill(0));
    const { impulses } = runJolt(samples, dt);
    assert.equal(impulses.length, 1);
    return impulses[0];
  }
  const soft = peakN(-7, 6, 1 / 60);
  const hard = peakN(-14, 6, 1 / 60);
  assert.ok(hard > soft * 1.8, `hard ${hard} should beat soft ${soft}`);
  near(peakN(-10, 6, 1 / 60), peakN(-10, 3, 1 / 30), 0.02);
});

test('jolt: a one-frame spike is rejected and does not start the opposite command', () => {
  const dt = 1 / 60;
  const samples = [].concat([-20], pulse(20, 0.1, dt), zeros(0.2, dt));
  const { impulses } = runJolt(samples, dt);
  assert.equal(impulses.length, 0);
});

test('jolt: after a push settles, a real pull is still recognized', () => {
  const dt = 1 / 60;
  const samples = [].concat(
    pulse(-9, 0.1, dt), pulse(9, 0.1, dt), zeros(0.2, dt),
    pulse(9, 0.1, dt), pulse(-9, 0.1, dt), zeros(0.2, dt)
  );
  const { impulses } = runJolt(samples, dt);
  assert.equal(impulses.length, 2);
  assert.ok(impulses[0] > 0);
  assert.ok(impulses[1] < 0);
});

test('vertical yaw follows Earth-up in portrait, landscape, and a 45 degree grip', () => {
  const portrait = Z.verticalYawRate({ x: 0, y: 1.25, z: 0 }, { x: 0, y: G, z: 0 });
  near(portrait, 1.25, 1e-9);

  const landscape = Z.verticalYawRate({ x: -0.8, y: 0, z: 0 }, { x: -G, y: 0, z: 0 });
  near(landscape, 0.8, 1e-9);

  const up45 = upForClockwiseRoll(Math.PI / 4);
  const unit = { x: up45.x / G, y: up45.y / G, z: 0 };
  const tilted = Z.verticalYawRate(
    { x: unit.x * 0.7, y: unit.y * 0.7, z: unit.z * 0.7 },
    up45
  );
  near(tilted, 0.7, 1e-9);

  const twist = Z.verticalYawRate({ x: 0, y: 0, z: 2 }, { x: 0, y: G, z: 0 });
  near(twist, 0, 1e-9);

  const rightTurn = Z.verticalYawRate({ x: 0, y: -0.4, z: 0 }, { x: 0, y: G, z: 0 });
  assert.ok(rightTurn < 0);
});

test('rotationRate axes are alpha=X, beta=Y, gamma=Z in degrees', () => {
  const omega = Z.rotationRateToOmega({ alpha: 90, beta: -45, gamma: 10 });
  near(omega.x, Math.PI / 2, 1e-9);
  near(omega.y, -Math.PI / 4, 1e-9);
  near(omega.z, 10 * DEG, 1e-9);
});

test('roll tracks clockwise phone roll through ±180 degrees without folding', () => {
  for (let deg = -180; deg <= 180; deg += 15) {
    const phi = deg * DEG;
    const roll = Z.screenRollFromUp(upForClockwiseRoll(phi), 0);
    assert.ok(roll != null, `roll missing at ${deg}`);
    angleNear(roll, phi, 1e-6);
  }
  const roll120 = Z.screenRollFromUp(upForClockwiseRoll(120 * DEG), 0);
  assert.ok(Math.abs(roll120) > 90 * DEG, '120° of roll must not fold back under 90°');
});

test('roll is level in landscape once the viewport has rotated, and defined upside down', () => {
  const landscape = Z.screenRollFromUp({ x: G, y: 0, z: 0 }, 90);
  near(landscape, 0, 1e-9);
  const other = Z.screenRollFromUp({ x: -G, y: 0, z: 0 }, 270);
  near(other, 0, 1e-9);
  const upside = Z.screenRollFromUp({ x: 0, y: -G, z: 0 }, 180);
  near(upside, 0, 1e-9);
  const heldUpside = Z.screenRollFromUp({ x: 0, y: -G, z: 0 }, 0);
  angleNear(heldUpside, Math.PI, 1e-6);
});

test('geometric pitch is positive when the top of the phone tilts away, and roll does not change it', () => {
  near(Z.screenPitchFromUp(upForPitch(0)), 0, 1e-9);
  const away = Z.screenPitchFromUp(upForPitch(20 * DEG));
  const toward = Z.screenPitchFromUp(upForPitch(-15 * DEG));
  near(away, 20 * DEG, 1e-9);
  near(toward, -15 * DEG, 1e-9);
  assert.ok(away > 0 && toward < 0);

  const rolled = upForClockwiseRoll(50 * DEG);
  const pitched = {
    x: rolled.x * Math.cos(18 * DEG),
    y: rolled.y * Math.cos(18 * DEG),
    z: Math.sin(18 * DEG) * G
  };
  near(Z.screenPitchFromUp(pitched), 18 * DEG, 1e-9);
});

test('iOS acceleration is flipped into the spec frame and g-units are scaled', () => {
  const ios = Z.normalizeSpecificForce({ x: 0, y: -G, z: 1 }, 'ios', 'mps2');
  near(ios.y, G, 1e-9);
  near(ios.z, -1, 1e-9);
  const android = Z.normalizeSpecificForce({ x: 0, y: G, z: 0 }, 'android', 'mps2');
  near(android.y, G, 1e-6);
  const gUnits = Z.normalizeSpecificForce({ x: 0, y: 0, z: 1 }, 'android', 'g');
  near(gUnits.z, G, 1e-6);
});

test('gravity estimate ignores a jolt and follows a real tilt from the gyro', () => {
  let up = { x: 0, y: G, z: 0 };
  const dt = 1 / 60;
  for (let i = 0; i < 18; i++) {
    up = Z.stepGravity(up, { x: 0, y: G, z: -16 }, { x: 0, y: 0, z: 0 }, dt);
  }
  assert.ok(Math.abs(up.z) < 0.35, `jolt pulled gravity to z=${up.z}`);

  up = { x: 0, y: G, z: 0 };
  const omegaX = 40 * DEG;
  for (let i = 0; i < 30; i++) {
    up = Z.stepGravity(up, { x: 0, y: G, z: 0 }, { x: omegaX, y: 0, z: 0 }, dt);
  }
  assert.ok(up.z < -0.5, `gyro tilt should move up.z, got ${up.z}`);
});

function makeController(extra) {
  return Z.createPhoneMotion(Object.assign({
    platform: 'android',
    joltSensitivity: 1,
    maxSpeed: 1.6,
    glideTime: 1.5,
    turnGain: 2,
    aimGain: 1.2,
    aimLimit: 1.2,
    getScreenAngle: function () { return 0; }
  }, extra || {}));
}

function sampleAtRest(up, extra) {
  return Object.assign({
    accelerationIncludingGravity: { x: up.x, y: up.y, z: up.z },
    rotationRate: { alpha: 0, beta: 0, gamma: 0 },
    platform: 'android',
    screenAngle: 0
  }, extra || {});
}

function play(ctl, frames) {
  const out = [];
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    ctl.feedSample(frame.sample, frame.t * 1000);
    out.push(ctl.step(frame.dt));
  }
  return out;
}

function restFrames(up, seconds, t0, extra) {
  const dt = 1 / 60;
  const n = Math.round(seconds / dt);
  const frames = [];
  for (let i = 0; i < n; i++) {
    frames.push({
      t: t0 + i * dt,
      dt: dt,
      sample: sampleAtRest(up, extra)
    });
  }
  return frames;
}

function accelFrames(up, aN, seconds, t0, extra) {
  const dt = 1 / 60;
  const n = Math.round(seconds / dt);
  const frames = [];
  for (let i = 0; i < n; i++) {
    frames.push({
      t: t0 + i * dt,
      dt: dt,
      sample: sampleAtRest(up, Object.assign({
        accelerationIncludingGravity: { x: up.x, y: up.y, z: up.z + aN }
      }, extra || {}))
    });
  }
  return frames;
}

test('trace: a push coasts forward and stops, and its stop phase does not go backward', () => {
  const ctl = makeController();
  const up = { x: 0, y: G, z: 0 };
  const frames = [].concat(
    restFrames(up, 0.45, 0),
    accelFrames(up, -10, 0.12, 0.45),
    accelFrames(up, 16, 0.14, 0.57),
    restFrames(up, 2.2, 0.71)
  );
  const motions = play(ctl, frames);
  let peak = 0;
  let minAfter = 0;
  let sawForward = false;
  for (const m of motions) {
    if (m.velF > peak) peak = m.velF;
    if (m.velF > 0.15) sawForward = true;
    if (sawForward && m.velF < minAfter) minAfter = m.velF;
  }
  assert.ok(peak > 0.45, `expected a real forward speed, peak ${peak}`);
  assert.ok(minAfter > -0.05, `stop phase reversed speed to ${minAfter}`);
  near(motions[motions.length - 1].velF, 0, 0.05);
});

test('trace: a pull produces backward speed', () => {
  const ctl = makeController();
  const up = { x: 0, y: G, z: 0 };
  const frames = [].concat(
    restFrames(up, 0.45, 0),
    accelFrames(up, 10, 0.12, 0.45),
    accelFrames(up, -10, 0.12, 0.57),
    restFrames(up, 0.3, 0.69)
  );
  const motions = play(ctl, frames);
  let lowest = 0;
  for (const m of motions) if (m.velF < lowest) lowest = m.velF;
  assert.ok(lowest < -0.4, `expected backward speed, got ${lowest}`);
});

test('trace: a harder push reaches a higher speed than a softer one', () => {
  function peakFor(accel) {
    const ctl = makeController();
    const up = { x: 0, y: G, z: 0 };
    const frames = [].concat(
      restFrames(up, 0.4, 0),
      accelFrames(up, accel, 0.12, 0.4),
      accelFrames(up, -accel, 0.12, 0.52),
      restFrames(up, 0.25, 0.64)
    );
    let peak = 0;
    for (const m of play(ctl, frames)) if (m.velF > peak) peak = m.velF;
    return peak;
  }
  const soft = peakFor(-7);
  const hard = peakFor(-15);
  assert.ok(hard > soft * 1.45, `hard ${hard} vs soft ${soft}`);
});

test('trace: a second push adds speed and a backward jolt while moving forward slows you', () => {
  const ctl = makeController({ glideTime: 2.4, maxSpeed: 2 });
  const up = { x: 0, y: G, z: 0 };
  const first = [].concat(
    restFrames(up, 0.4, 0),
    accelFrames(up, -8, 0.1, 0.4),
    accelFrames(up, 8, 0.1, 0.5),
    restFrames(up, 0.25, 0.6)
  );
  const motions = play(ctl, first);
  const afterFirst = motions[motions.length - 1].velF;
  assert.ok(afterFirst > 0.3, `first push too weak: ${afterFirst}`);

  const t1 = first[first.length - 1].t + 1 / 60;
  const second = [].concat(
    accelFrames(up, -8, 0.1, t1),
    accelFrames(up, 8, 0.1, t1 + 0.1),
    restFrames(up, 0.2, t1 + 0.2)
  );
  const more = play(ctl, second);
  let peak = afterFirst;
  for (const m of more) if (m.velF > peak) peak = m.velF;
  assert.ok(peak > afterFirst + 0.25, `second push did not add speed (${afterFirst} -> ${peak})`);

  const ctl2 = makeController({ glideTime: 3, maxSpeed: 2 });
  const setup = [].concat(
    restFrames(up, 0.4, 0),
    accelFrames(up, -12, 0.12, 0.4),
    accelFrames(up, 12, 0.12, 0.52),
    restFrames(up, 0.2, 0.64)
  );
  const going = play(ctl2, setup);
  const beforeBrake = going[going.length - 1].velF;
  assert.ok(beforeBrake > 0.5);
  const t2 = setup[setup.length - 1].t + 1 / 60;
  const braking = [].concat(
    accelFrames(up, 9, 0.1, t2),
    accelFrames(up, -9, 0.1, t2 + 0.1),
    restFrames(up, 0.15, t2 + 0.2)
  );
  const slowed = play(ctl2, braking);
  let lowest = beforeBrake;
  for (const m of slowed) if (m.velF < lowest) lowest = m.velF;
  assert.ok(lowest < beforeBrake - 0.25, `backward jolt did not slow ${beforeBrake} (now ${lowest})`);
});

function yawFrames(up, rateDeg, seconds, t0, screenAngle) {
  const dt = 1 / 60;
  const n = Math.round(seconds / dt);
  const unit = { x: up.x / G, y: up.y / G, z: up.z / G };
  const frames = [];
  for (let i = 0; i < n; i++) {
    frames.push({
      t: t0 + i * dt,
      dt: dt,
      sample: {
        accelerationIncludingGravity: { x: up.x, y: up.y, z: up.z },
        rotationRate: {
          alpha: unit.x * rateDeg,
          beta: unit.y * rateDeg,
          gamma: unit.z * rateDeg
        },
        platform: 'android',
        screenAngle: screenAngle || 0
      }
    });
  }
  return frames;
}

function sumYaw(motions) {
  let yaw = 0;
  for (const m of motions) yaw += m.deltaYaw;
  return yaw;
}

test('trace: yaw follows body rotation about vertical in three grips and does not drift while still', () => {
  const grips = [
    { name: 'portrait', up: { x: 0, y: G, z: 0 }, screen: 0 },
    { name: 'landscape', up: { x: G, y: 0, z: 0 }, screen: 90 },
    { name: 'diagonal', up: upForClockwiseRoll(Math.PI / 4), screen: 0 }
  ];
  const bodyDeg = 60 * 0.5;
  const expected = bodyDeg * 2 * DEG;
  for (const grip of grips) {
    const ctl = makeController({ turnGain: 2 });
    const frames = [].concat(
      restFrames(grip.up, 0.3, 0, { screenAngle: grip.screen }),
      yawFrames(grip.up, 60, 0.5, 0.3, grip.screen),
      restFrames(grip.up, 0.4, 0.8, { screenAngle: grip.screen })
    );
    const motions = play(ctl, frames);
    const yaw = sumYaw(motions);
    near(yaw, expected, expected * 0.08, `${grip.name} yaw ${yaw} vs ${expected}`);

    let after = 0;
    const stopAt = Math.round(0.8 * 60);
    for (let i = stopAt; i < motions.length; i++) after += motions[i].deltaYaw;
    assert.ok(Math.abs(after) < 0.5 * DEG, `${grip.name} coasted ${after} rad after the turn stopped`);
  }
});

test('trace: twisting the phone about the screen normal does not yaw while held upright', () => {
  const ctl = makeController({ turnGain: 4 });
  const up = { x: 0, y: G, z: 0 };
  const dt = 1 / 60;
  const frames = restFrames(up, 0.2, 0);
  for (let i = 0; i < 30; i++) {
    frames.push({
      t: 0.2 + i * dt,
      dt: dt,
      sample: {
        accelerationIncludingGravity: { x: 0, y: G, z: 0 },
        rotationRate: { alpha: 0, beta: 0, gamma: 90 },
        platform: 'android',
        screenAngle: 0
      }
    });
  }
  const yaw = sumYaw(play(ctl, frames));
  assert.ok(Math.abs(yaw) < 1 * DEG, `screen twist produced yaw ${yaw}`);
});

test('trace: a steady bias while the phone is still does not keep turning the view', () => {
  const ctl = makeController({ turnGain: 3 });
  const up = { x: 0, y: G, z: 0 };
  const dt = 1 / 60;
  const frames = [];
  const total = 10;
  const n = Math.round(total / dt);
  for (let i = 0; i < n; i++) {
    frames.push({
      t: i * dt,
      dt: dt,
      sample: {
        accelerationIncludingGravity: { x: up.x, y: up.y, z: up.z },
        rotationRate: { alpha: 0, beta: 1.5, gamma: 0 },
        platform: 'android',
        screenAngle: 0
      }
    });
  }
  const motions = play(ctl, frames);
  let late = 0;
  const from = Math.round(7 / dt);
  for (let i = from; i < motions.length; i++) late += motions[i].deltaYaw;
  assert.ok(Math.abs(late) < 1.5 * DEG, `drifted ${late / DEG} deg over the last 3s`);
});

test('trace: a real slow turn is not swallowed by bias learning', () => {
  const ctl = makeController({ turnGain: 2 });
  const up = { x: 0, y: G, z: 0 };
  const frames = [].concat(
    restFrames(up, 0.4, 0),
    yawFrames(up, 12, 0.5, 0.4, 0)
  );
  const yaw = sumYaw(play(ctl, frames));
  const expected = 12 * 0.5 * 2 * DEG;
  near(yaw, expected, expected * 0.2);
});

function slewRoll(phi0, phi1, seconds, t0, screenAngle) {
  const dt = 1 / 60;
  const n = Math.max(1, Math.round(seconds / dt));
  const rate = (phi1 - phi0) / (n * dt);
  const frames = [];
  for (let i = 0; i < n; i++) {
    const phi = phi0 + (phi1 - phi0) * ((i + 1) / n);
    frames.push({
      t: t0 + i * dt,
      dt: dt,
      sample: {
        accelerationIncludingGravity: upForClockwiseRoll(phi),
        rotationRate: { alpha: 0, beta: 0, gamma: -rate / DEG },
        platform: 'android',
        screenAngle: screenAngle || 0
      }
    });
  }
  return frames;
}

function slewPitch(theta0, theta1, seconds, t0) {
  const dt = 1 / 60;
  const n = Math.max(1, Math.round(seconds / dt));
  const rate = (theta1 - theta0) / (n * dt);
  const frames = [];
  for (let i = 0; i < n; i++) {
    const theta = theta0 + (theta1 - theta0) * ((i + 1) / n);
    frames.push({
      t: t0 + i * dt,
      dt: dt,
      sample: {
        accelerationIncludingGravity: upForPitch(theta),
        rotationRate: { alpha: -rate / DEG, beta: 0, gamma: 0 },
        platform: 'android',
        screenAngle: 0
      }
    });
  }
  return frames;
}

test('trace: roll stays correct past 90 degrees and does not flip while crossing 180', () => {
  const ctl = makeController();
  let t = 0;
  function hold(phi, seconds, screenAngle) {
    const frames = restFrames(upForClockwiseRoll(phi), seconds, t, { screenAngle: screenAngle || 0 });
    t += frames.length / 60;
    return play(ctl, frames);
  }
  function slew(a, b, seconds, screenAngle) {
    const frames = slewRoll(a, b, seconds, t, screenAngle);
    t += frames.length / 60;
    return play(ctl, frames);
  }

  hold(0, 0.25, 0);
  slew(0, 45 * DEG, 0.35, 0);
  let last = hold(45 * DEG, 0.3, 0);
  angleNear(last[last.length - 1].roll, Z.CAMERA_ROLL_SIGN * 45 * DEG, 3 * DEG);

  slew(45 * DEG, 120 * DEG, 0.4, 0);
  last = hold(120 * DEG, 0.3, 0);
  angleNear(last[last.length - 1].roll, Z.CAMERA_ROLL_SIGN * 120 * DEG, 4 * DEG);
  assert.ok(Math.abs(last[last.length - 1].roll) > 90 * DEG, '120° of roll folded back under 90°');

  slew(120 * DEG, 150 * DEG, 0.25, 0);
  hold(150 * DEG, 0.25, 0);
  const crossing = slew(150 * DEG, 210 * DEG, 0.4, 0);
  for (const m of crossing) {
    assert.ok(Math.abs(m.roll) > 2.2, `horizon flipped through level (${m.roll} rad)`);
  }
  last = hold(210 * DEG, 0.3, 0);
  angleNear(last[last.length - 1].roll, Z.CAMERA_ROLL_SIGN * (210 * DEG), 5 * DEG);

  const ctlLand = makeController();
  const land = play(ctlLand, restFrames({ x: G, y: 0, z: 0 }, 0.8, 0, { screenAngle: 90 }));
  angleNear(land[land.length - 1].roll, 0, 3 * DEG);
});

test('trace: tilting the top of the phone away aims down, and CAL recenters', () => {
  const ctl = makeController({ aimGain: 1.2, aimLimit: 1.2 });
  let t = 0;
  const upright = restFrames(upForPitch(0), 0.35, t);
  t += upright.length / 60;
  const slew = slewPitch(0, 20 * DEG, 0.4, t);
  t += slew.length / 60;
  const held = restFrames(upForPitch(20 * DEG), 0.35, t);
  t += held.length / 60;
  const motions = play(ctl, [].concat(upright, slew, held));
  const aim = motions[motions.length - 1].pitch;
  near(aim, -20 * DEG * 1.2, 3 * DEG);
  assert.ok(aim < 0, 'top tilted away should aim down');

  ctl.calibrate();
  const recentered = play(ctl, restFrames(upForPitch(20 * DEG), 0.3, t + 0.05));
  near(recentered[recentered.length - 1].pitch, 0, 2 * DEG);

  const ctl2 = makeController({ aimGain: 1, aimLimit: 1 });
  let t2 = 0;
  const up2 = restFrames(upForPitch(0), 0.3, t2);
  t2 += up2.length / 60;
  const downSlew = slewPitch(0, -18 * DEG, 0.4, t2);
  t2 += downSlew.length / 60;
  const downHold = restFrames(upForPitch(-18 * DEG), 0.3, t2);
  const down = play(ctl2, [].concat(up2, downSlew, downHold));
  assert.ok(down[down.length - 1].pitch > 12 * DEG, 'top tilted toward you should aim up');
});

test('trace: invert aim flips the new default and does not undo it by default', () => {
  function aimFor(extra) {
    const ctl = makeController(Object.assign({ aimGain: 1, aimLimit: 1 }, extra || {}));
    let t = 0;
    const upright = restFrames(upForPitch(0), 0.3, t);
    t += upright.length / 60;
    const slew = slewPitch(0, 20 * DEG, 0.35, t);
    t += slew.length / 60;
    const held = restFrames(upForPitch(20 * DEG), 0.3, t);
    return play(ctl, [].concat(upright, slew, held)).pop().pitch;
  }
  const normal = aimFor();
  const inverted = aimFor({ invertPitch: true });
  assert.ok(normal < 0);
  assert.ok(inverted > 0);
  near(inverted, -normal, 3 * DEG);
});

test('trace: a push does not drag the horizon or the aim', () => {
  const ctl = makeController();
  const up = upForPitch(8 * DEG);
  const frames = [].concat(
    restFrames(up, 0.45, 0),
    accelFrames(up, -18, 0.2, 0.45),
    accelFrames(up, 18, 0.2, 0.65)
  );
  const motions = play(ctl, frames);
  const before = motions[Math.round(0.44 * 60)];
  let worstPitch = 0;
  let worstRoll = 0;
  for (let i = Math.round(0.45 * 60); i < motions.length; i++) {
    worstPitch = Math.max(worstPitch, Math.abs(motions[i].pitch - before.pitch));
    const d = Math.atan2(Math.sin(motions[i].roll - before.roll), Math.cos(motions[i].roll - before.roll));
    worstRoll = Math.max(worstRoll, Math.abs(d));
  }
  assert.ok(worstPitch < 2.5 * DEG, `pitch moved ${worstPitch / DEG}° during a push`);
  assert.ok(worstRoll < 2.5 * DEG, `roll moved ${worstRoll / DEG}° during a push`);
});

test('trace: iOS samples with flipped acceleration push the same way as Android', () => {
  function peak(platform, sign) {
    const ctl = makeController({ platform: platform });
    const up = { x: 0, y: G, z: 0 };
    const frames = [].concat(
      restFrames(up, 0.4, 0, { platform: platform }),
      accelFrames(up, -11 * sign, 0.12, 0.4, { platform: platform }),
      accelFrames(up, 11 * sign, 0.12, 0.52, { platform: platform }),
      restFrames(up, 0.2, 0.64, { platform: platform })
    );
    if (platform === 'ios') {
      for (const frame of frames) {
        const a = frame.sample.accelerationIncludingGravity;
        frame.sample.accelerationIncludingGravity = { x: -a.x, y: -a.y, z: -a.z };
        frame.sample.platform = 'ios';
      }
    }
    let best = 0;
    for (const m of play(ctl, frames)) if (m.velF > best) best = m.velF;
    return best;
  }
  const android = peak('android', 1);
  const ios = peak('ios', 1);
  assert.ok(android > 0.4 && ios > 0.4, `android ${android} ios ${ios}`);
  near(ios, android, 0.15);
});

test('trace: roll smoothing matches at 30 Hz and 60 Hz', () => {
  function rollAt(dt) {
    const ctl = makeController();
    const up = upForClockwiseRoll(40 * DEG);
    const n = Math.round(0.2 / dt);
    const frames = [];
    for (let i = 0; i < n; i++) {
      frames.push({ t: i * dt, dt: dt, sample: sampleAtRest(up) });
    }
    const motions = play(ctl, frames);
    return motions[motions.length - 1].roll;
  }
  const a = rollAt(1 / 60);
  const b = rollAt(1 / 30);
  angleNear(a, b, 0.02);
});

test('defaults give a harder jolt more speed and a longer coast than V2.7', () => {
  assert.equal(Z.DEFAULT_TUNING.glideTime, 2.5);
  assert.ok(Z.DEFAULT_TUNING.speedPerMps >= 1.3 && Z.DEFAULT_TUNING.speedPerMps <= 1.5);
  assert.ok(Z.DEFAULT_TUNING.maxSpeed >= Z.V27_TUNING.maxSpeed * 1.3, 'max speed must not cap the faster jolt back down');
  assert.equal(Z.DEFAULT_TUNING.pitchSign, -1);

  function peak(speedPerMps, maxSpeed) {
    const ctl = makeController({ speedPerMps: speedPerMps, maxSpeed: maxSpeed, glideTime: 2.5 });
    const up = { x: 0, y: G, z: 0 };
    const frames = [].concat(
      restFrames(up, 0.4, 0),
      accelFrames(up, -8, 0.1, 0.4),
      accelFrames(up, 8, 0.1, 0.5),
      restFrames(up, 0.2, 0.6)
    );
    let best = 0;
    for (const m of play(ctl, frames)) if (m.velF > best) best = m.velF;
    return best;
  }
  const oldScale = peak(1, 4);
  const now = peak(Z.DEFAULT_TUNING.speedPerMps, Z.DEFAULT_TUNING.maxSpeed);
  near(now, oldScale * Z.DEFAULT_TUNING.speedPerMps, oldScale * 0.08);
  assert.ok(now < Z.DEFAULT_TUNING.maxSpeed - 0.05, `a moderate push was capped at ${now}`);
});

test('saved V2.7 settings pick up the flipped aim and the new speed defaults', () => {
  const fresh = Z.migrateSettings(null);
  assert.equal(fresh.settingsVersion, Z.SETTINGS_VERSION);
  assert.equal(fresh.invertPitch, false);
  assert.equal(fresh.pitchSign, -1);
  assert.equal(fresh.maxSpeed, Z.DEFAULT_TUNING.maxSpeed);
  assert.equal(fresh.glideTime, 2.5);

  const oldDefaults = Z.migrateSettings({
    settingsVersion: 1,
    maxSpeed: 1.25,
    glideTime: 1.5,
    speedPerMps: 1,
    pitchSign: 1,
    aimGain: 1.6,
    joltSensitivity: 1.4
  });
  assert.equal(oldDefaults.settingsVersion, 2);
  assert.equal(oldDefaults.pitchSign, -1);
  assert.equal(oldDefaults.invertPitch, false);
  assert.equal(oldDefaults.maxSpeed, Z.DEFAULT_TUNING.maxSpeed);
  assert.equal(oldDefaults.glideTime, 2.5);
  assert.equal(oldDefaults.speedPerMps, Z.DEFAULT_TUNING.speedPerMps);
  assert.equal(oldDefaults.aimGain, 1.6);
  assert.equal(oldDefaults.joltSensitivity, 1.4);

  const custom = Z.migrateSettings({
    maxSpeed: 1,
    glideTime: 2,
    pitchSign: -1,
    turnGain: 5
  });
  assert.equal(custom.maxSpeed, 1);
  assert.equal(custom.glideTime, 2);
  assert.equal(custom.turnGain, 5);
  assert.equal(custom.invertPitch, true, 'an absolute V2.7 sign of -1 becomes invert-on after the flip');
  assert.equal(custom.pitchSign, 1);

  const relative = Z.migrateSettings({ settingsVersion: 1, invertPitch: true, maxSpeed: 0.8 });
  assert.equal(relative.invertPitch, true);
  assert.equal(relative.pitchSign, 1);
  assert.equal(relative.maxSpeed, 0.8);

  const already = Z.migrateSettings({
    settingsVersion: 2,
    invertPitch: false,
    maxSpeed: 1.25,
    glideTime: 1.5,
    pitchSign: 1
  });
  assert.equal(already.invertPitch, false);
  assert.equal(already.pitchSign, -1);
  assert.equal(already.maxSpeed, 1.25, 'a V2.8 player who picked the old max speed keeps it');
  assert.equal(already.glideTime, 1.5);
});

test('a saved stick mode is ignored and the motion panel defaults to collapsed', () => {
  const fresh = Z.migrateSettings(null);
  assert.equal(fresh.motionPanelOpen, false);
  assert.equal(fresh.mobileMode, undefined);

  const stick = Z.migrateSettings({
    settingsVersion: 2,
    mobileMode: 'stick',
    invertPitch: false,
    maxSpeed: 1.1,
    motionPanelOpen: true
  });
  assert.equal(stick.mobileMode, undefined);
  assert.equal(stick.motionPanelOpen, true);
  assert.equal(stick.maxSpeed, 1.1);
  assert.equal(stick.invertPitch, false);
  assert.equal(stick.pitchSign, -1);

  const oldStick = Z.migrateSettings({ settingsVersion: 1, mobileMode: 'stick', pitchSign: 1, maxSpeed: 1.25 });
  assert.equal(oldStick.mobileMode, undefined);
  assert.equal(oldStick.motionPanelOpen, false);
  assert.equal(oldStick.pitchSign, -1);
});

test('on-screen move buttons default off and a saved choice is kept', () => {
  assert.equal(Z.migrateSettings(null).showMoveButtons, false);
  const kept = Z.migrateSettings({ settingsVersion: 2, showMoveButtons: true, invertPitch: false, maxSpeed: 1.1 });
  assert.equal(kept.showMoveButtons, true);
  assert.equal(kept.maxSpeed, 1.1);
  assert.equal(Z.migrateSettings({ settingsVersion: 2, invertPitch: true }).showMoveButtons, false);
});

test('shipped page is V3.1, phone motion only, and the motion panel starts collapsed', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /motion-controls\.js/);
  assert.match(html, /stats-store\.js/);
  assert.match(html, /V3\.1/);
  assert.equal(html.includes('V3.0'), false);
  assert.equal(html.includes('V2.9'), false);
  assert.equal(html.includes('V2.8'), false);
  assert.equal(html.includes('V2.7'), false);
  assert.equal(html.includes('Math.abs(this.gScreenY)'), false);
  assert.equal(html.includes('opt-imu-invert'), false);
  assert.equal(html.includes('DEPLOY INTO MISSION'), false);
  assert.equal(html.includes('DEPLOY WITH PHONE MOTION'), false);
  assert.equal(html.includes('id="btn-start"'), false);
  assert.equal(html.includes('id="btn-start-imu"'), false);
  assert.equal(html.includes('id="stick-zone"'), false);
  assert.equal(html.includes('id="stick-knob"'), false);
  assert.equal(html.includes('stick-mode'), false);
  assert.equal(html.includes('id="opt-mobile-mode"'), false);
  assert.equal(html.includes('Virtual Stick'), false);
  assert.equal(html.includes('lookId'), false);
  assert.equal(html.includes('id="btn-imu-toggle"'), false);
  assert.equal(html.includes('bottom: 204px'), false);
  assert.equal(html.includes('bottom: 268px'), false);
  assert.match(html, /id="btn-deploy"/);
  assert.match(html, />DEPLOY</);
  assert.match(html, /id="imu-dock" class="hidden collapsed"/);
  assert.match(html, /id="btn-motion-toggle"/);
  assert.match(html, /id="screen-motion-denied"/);
  assert.match(html, /id="btn-motion-retry"/);
  assert.match(html, /id="opt-jolt"/);
  assert.match(html, /id="opt-invert-pitch"/);
  assert.match(html, /id="sensor-debug"/);
  assert.match(html, /value="1\.75"/);
  assert.match(html, /value="2\.5"/);
  assert.match(html, /max="4"/);
  assert.match(html, /mag > 2\.2/);
  assert.match(html, /migrateSettings/);
  const motion = fs.readFileSync(path.join(__dirname, '..', 'motion-controls.js'), 'utf8');
  assert.match(motion, /zoran-shooter-settings/);
  assert.match(motion, /VERSION = '3\.1'/);
  assert.match(html, /desktop-input\.js/);
  assert.match(html, /id="opt-move-buttons"/);
  assert.match(html, /id="move-pad"/);
  assert.match(html, /id="recal-prompt"/);
  assert.match(html, /Hold still to recalibrate/);
  assert.match(html, /id="btn-imu-recenter"/);
  assert.match(html, /id="btn-sensor-log"/);
  assert.match(html, /id="cal-hint"/);
  assert.equal(motion.includes("passthrough = ['quality', 'mobileMode'"), false);
  assert.match(html, /Created from Val's ideas \(VA3FOD\)/);
  assert.match(html, /aschiuta@gmail\.com/);
  assert.match(html, /id="screen-stats"/);
  assert.match(html, /id="screen-about"/);
  assert.match(html, /id="about-copy"/);
  assert.match(html, /Phone motion needs a secure page/);
  assert.match(html, /toward you to aim up/);
  const redirect = fs.readFileSync(path.join(__dirname, '..', 'zoran_shooter_modern.html'), 'utf8');
  assert.match(redirect, /location\.replace\('\.\/'\)/);
});
