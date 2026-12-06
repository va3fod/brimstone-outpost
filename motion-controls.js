/*
 * Phone motion math for Zoran Shooter.
 *
 * The phone is a window held in front of the player. These functions turn
 * devicemotion samples into four independent things:
 *
 *   1. A forward/back jolt along the screen normal (device +Z, out of the
 *      screen toward the player's face). A push away is negative acceleration
 *      on that axis, followed by a stop. The stop is part of the same gesture.
 *   2. Yaw rate about the Earth-vertical axis: the gyro vector projected onto
 *      the measured "up" direction. Positive is a left turn, matching the game.
 *   3. Roll of the screen against gravity, so the rendered floor can stay level.
 *   4. Pitch of the screen normal against a neutral grip, so tilting aims.
 *      Geometric pitch is positive when the top of the phone tilts away.
 *      The aim sign is the opposite (V2.8): that tilt aims down. Invert
 *      aim flips it again, relative to this default.
 *
 * Device frame (W3C, portrait natural orientation, independent of CSS rotation):
 *   +X right, +Y toward the top of the phone, +Z out of the screen.
 * Specific force (what accelerationIncludingGravity reports on Android and in
 * the spec) points UP at rest. A phone lying screen-up reads about +9.81 on Z.
 * iOS Safari reports the opposite sign; normalizeSpecificForce flips it.
 *
 * rotationRate on current Chrome, Firefox, and Safari builds:
 *   alpha = X, beta = Y, gamma = Z, degrees per second, right-hand rule
 *   (positive is clockwise when looking along the axis).
 * Some phones still report radians, swap to the old spec order
 * (alpha = Z, beta = X, gamma = Y), or negate every axis. The controller
 * keeps the Chrome reading unless a real tilt proves another one.
 *
 * screen.orientation.angle is degrees clockwise that the viewport's "up"
 * is rotated from the phone's +Y. 0 portrait, 90 / 270 the two landscapes.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ZoranMotion = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GRAVITY = 9.80665;
  const VERSION = '3.1';
  const SETTINGS_VERSION = 2;
  const SETTINGS_KEY = 'zoran-shooter-settings';
  /* What V2.7 stored, when it stored anything. Used only to recognize
     "still on the old defaults" during migration. */
  const V27_TUNING = {
    maxSpeed: 1.25,
    glideTime: 1.5,
    speedPerMps: 1,
    pitchSign: 1
  };

  const DEFAULT_TUNING = {
    joltSensitivity: 1,
    maxSpeed: 1.75,
    glideTime: 2.5,
    turnGain: 3,
    aimGain: 1.2,
    aimLimit: 0.55,
    /* Impulse scale. 1.4 is about 40% more speed from the same shove than V2.7. */
    speedPerMps: 1.4,
    /* -1: top of the phone tilted away aims down. +1 is the V2.7 direction. */
    pitchSign: -1,
    invertPitch: false
  };

  const BIAS_TAU = 2.8;
  const STILL_OMEGA = 0.07;
  const STILL_ACCEL = 0.9;
  const STILL_HOLD = 0.3;
  const YAW_DEADZONE = 0.008;
  const GRAVITY_TAU = 0.45;
  const AN_TAU = 0.018;
  const ROLL_TAU = 0.07;
  const PITCH_TAU = 0.08;
  /* Positive camera.rotation.z moves world-up toward screen-right, so a
     clockwise phone roll (positive math roll) needs the opposite sign. */
  const CAMERA_ROLL_SIGN = -1;

  function clamp(v, lo, hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function finite(n) {
    return typeof n === 'number' && Number.isFinite(n);
  }

  function hypot3(v) {
    return Math.hypot(v.x, v.y, v.z);
  }

  function scale(v, s) {
    return { x: v.x * s, y: v.y * s, z: v.z * s };
  }

  function add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
  }

  function sub(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }

  function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  function angleBetween(a, b) {
    const am = hypot3(a);
    const bm = hypot3(b);
    if (am < 1e-8 || bm < 1e-8) return 0;
    return Math.acos(clamp(dot(a, b) / (am * bm), -1, 1));
  }

  function cross(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }

  function normalize(v) {
    const m = hypot3(v);
    if (m < 1e-8) return { x: 0, y: 1, z: 0 };
    return scale(v, 1 / m);
  }

  function damp(current, target, dt, tau) {
    if (!(tau > 0) || !(dt > 0)) return target;
    const a = 1 - Math.exp(-dt / tau);
    return current + (target - current) * a;
  }

  function dampAngle(current, target, dt, tau) {
    if (!(tau > 0) || !(dt > 0)) return wrapAngle(target);
    const a = 1 - Math.exp(-dt / tau);
    const delta = wrapAngle(target - current);
    return wrapAngle(current + delta * a);
  }

  function wrapAngle(rad) {
    return Math.atan2(Math.sin(rad), Math.cos(rad));
  }

  function lowPass(prev, value, dt, tau) {
    if (!(tau > 0) || !(dt > 0)) return value;
    const a = 1 - Math.exp(-dt / tau);
    return prev + (value - prev) * a;
  }

  /**
   * Viewport axes from a vector that lies in the phone's screen plane.
   * angleDeg is clockwise from device +Y to screen-up (screen.orientation.angle).
   * Returns { x: screen right, y: screen up }.
   */
  function devicePlanarToScreen(dx, dy, screenAngleDeg) {
    const rad = (screenAngleDeg || 0) * Math.PI / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return {
      x: dx * c - dy * s,
      y: dx * s + dy * c
    };
  }

  /**
   * How far the phone is rolled clockwise, in radians, as the player looks
   * at the screen. 0 means screen-up matches world-up. Continuous through
   * ±180 (no absolute-value fold). Returns null when the phone is face-up
   * or face-down and roll is undefined.
   */
  function screenRollFromUp(up, screenAngleDeg) {
    if (!up) return null;
    const screen = devicePlanarToScreen(up.x, up.y, screenAngleDeg || 0);
    const planar = Math.hypot(screen.x, screen.y);
    const mag = hypot3(up);
    if (mag < 1e-6 || planar < mag * 0.18) return null;
    return Math.atan2(-screen.x, screen.y);
  }

  /**
   * Elevation of the screen normal above the horizontal, in radians.
   * Positive: the top of the screen is tilted away from the player
   * (the glass faces somewhat upward — aim up).
   */
  function screenPitchFromUp(up) {
    if (!up) return 0;
    const mag = hypot3(up);
    if (mag < 1e-6) return 0;
    return Math.asin(clamp(up.z / mag, -1, 1));
  }

  /**
   * Rotation rate about Earth-up, in rad/s. Positive is a left turn
   * (right-hand rotation about the up vector). `up` is specific force
   * (points up). `omega` is rad/s in the device frame, right-hand.
   */
  function verticalYawRate(omega, up) {
    if (!omega || !up) return 0;
    const mag = hypot3(up);
    if (mag < 1e-6) return 0;
    return dot(omega, up) / mag;
  }

  function rotationRateToOmega(rotationRate) {
    if (!rotationRate) return null;
    const x = rotationRate.alpha;
    const y = rotationRate.beta;
    const z = rotationRate.gamma;
    if (!finite(x) || !finite(y) || !finite(z)) return null;
    const d2r = Math.PI / 180;
    return { x: x * d2r, y: y * d2r, z: z * d2r };
  }

  /* order 'spec' is the old written spec: alpha about Z, beta about X, gamma about Y. */
  const RATE_CONVENTIONS = [
    { id: 'chrome-deg+', order: 'chrome', unit: 'deg', sign: 1 },
    { id: 'chrome-deg-', order: 'chrome', unit: 'deg', sign: -1 },
    { id: 'spec-deg+', order: 'spec', unit: 'deg', sign: 1 },
    { id: 'spec-deg-', order: 'spec', unit: 'deg', sign: -1 },
    { id: 'chrome-rad+', order: 'chrome', unit: 'rad', sign: 1 },
    { id: 'chrome-rad-', order: 'chrome', unit: 'rad', sign: -1 },
    { id: 'spec-rad+', order: 'spec', unit: 'rad', sign: 1 },
    { id: 'spec-rad-', order: 'spec', unit: 'rad', sign: -1 }
  ];

  function omegaFromRate(rotationRate, conv) {
    if (!rotationRate || !conv) return null;
    const alpha = rotationRate.alpha;
    const beta = rotationRate.beta;
    const gamma = rotationRate.gamma;
    if (!finite(alpha) || !finite(beta) || !finite(gamma)) return null;
    const x = conv.order === 'spec' ? beta : alpha;
    const y = conv.order === 'spec' ? gamma : beta;
    const z = conv.order === 'spec' ? alpha : gamma;
    const s = (conv.unit === 'rad' ? 1 : Math.PI / 180) * conv.sign;
    return { x: x * s, y: y * s, z: z * s };
  }

  /**
   * Spec-frame specific force, m/s², pointing up at rest.
   * platform 'ios' negates all three axes. units 'g' scales by standard gravity.
   */
  function normalizeSpecificForce(accel, platform, units) {
    if (!accel || !finite(accel.x) || !finite(accel.y) || !finite(accel.z)) return null;
    const sign = platform === 'ios' ? -1 : 1;
    let v = { x: sign * accel.x, y: sign * accel.y, z: sign * accel.z };
    if (units === 'g') v = scale(v, GRAVITY);
    return v;
  }

  function detectMotionPlatform(nav) {
    const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
    if (!n) return 'android';
    const ua = n.userAgent || '';
    if (/iPad|iPhone|iPod/i.test(ua)) return 'ios';
    if (n.platform === 'MacIntel' && (n.maxTouchPoints || 0) > 1) return 'ios';
    return 'android';
  }

  function readScreenAngle() {
    try {
      if (typeof screen !== 'undefined' && screen.orientation && finite(screen.orientation.angle)) {
        return screen.orientation.angle;
      }
    } catch (err) { /* some browsers throw on screen.orientation */ }
    if (typeof window !== 'undefined' && finite(window.orientation)) {
      return window.orientation < 0 ? window.orientation + 360 : window.orientation;
    }
    return 0;
  }

  /**
   * World-fixed vector expressed in the device frame, after the device
   * rotates with right-hand angular velocity omega (rad/s) for dt seconds.
   */
  function rotateWorldVector(v, omega, dt) {
    if (!omega || !(dt > 0)) return { x: v.x, y: v.y, z: v.z };
    const wmag = hypot3(omega);
    const theta = wmag * dt;
    if (theta < 1e-8) return { x: v.x, y: v.y, z: v.z };
    const k = scale(omega, -1 / wmag);
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    const kxv = cross(k, v);
    const kdv = dot(k, v);
    return add(add(scale(v, c), scale(kxv, s)), scale(k, kdv * (1 - c)));
  }

  /**
   * Complementary gravity estimate. `up` and the return value are specific
   * force (points up, magnitude GRAVITY). Gyro carries the tilt instantly.
   * The accelerometer only nudges it, and a sample whose magnitude is far
   * from 1 g (a jolt) is ignored.
   */
  function stepGravity(up, specific, omega, dt, opts) {
    const tau = (opts && opts.tau) || GRAVITY_TAU;
    const predicted = rotateWorldVector(up, omega, dt);
    let trust = 0;
    if (specific) {
      const measuredMag = hypot3(specific);
      if (measuredMag > 1) {
        const magErr = Math.abs(measuredMag - GRAVITY) / GRAVITY;
        trust = Math.exp(-magErr * magErr * 12);
        /* A jolt shoves the accelerometer without a matching gyro rate.
           Ignoring that disagreement keeps the tilt from leaking into yaw. */
        /* Trust the accelerometer only when it agrees with the gyro.
           A jolt disagrees without a matching rotation, so it cannot
           tilt "up" and turn a screen twist into yaw. */
        const ang = angleBetween(predicted, specific);
        if (ang > 0.12) trust *= Math.exp(-ang * ang * 28);
      }
    }
    const alpha = (1 - Math.exp(-(dt > 0 ? dt : 0) / Math.max(0.05, tau))) * trust;
    const measured = specific || predicted;
    const blended = {
      x: predicted.x * (1 - alpha) + measured.x * alpha,
      y: predicted.y * (1 - alpha) + measured.y * alpha,
      z: predicted.z * (1 - alpha) + measured.z * alpha
    };
    const m = hypot3(blended);
    if (m < 1e-6) return { x: 0, y: GRAVITY, z: 0 };
    return scale(blended, GRAVITY / m);
  }

  function createJoltState() {
    return { phase: 'idle', dir: 0, vel: 0, peak: 0, time: 0, quiet: 0 };
  }

  function joltParamsForSensitivity(sensitivity, speedPerMps) {
    const s = clamp(finite(sensitivity) ? sensitivity : 1, 0.35, 2.5);
    const threshold = 4.2 / s;
    const scale = finite(speedPerMps) ? speedPerMps : DEFAULT_TUNING.speedPerMps;
    return {
      threshold: threshold,
      quiet: threshold * 0.42,
      speedPerMps: scale,
      minSurge: 0.05,
      maxSurge: 0.45,
      minPeak: 0.05,
      settle: 0.06
    };
  }

  /**
   * One sample of the push/pull detector.
   * aN > 0 accelerates the phone toward the player's face.
   * Returns { state, impulse } where impulse > 0 means "go forward".
   * The braking half of a push stays inside the gesture and cannot start a pull.
   */
  function stepJolt(state, aN, dt, params) {
    const s = {
      phase: state.phase,
      dir: state.dir,
      vel: state.vel,
      peak: state.peak,
      time: state.time,
      quiet: state.quiet
    };
    const p = params;
    const stepDt = dt > 0 ? dt : 0;
    let impulse = 0;
    const calm = Math.abs(aN) < p.quiet;

    if (s.phase === 'idle') {
      if (aN <= -p.threshold) {
        s.phase = 'surge';
        s.dir = 1;
        s.vel = 0;
        s.peak = 0;
        s.time = 0;
        s.quiet = 0;
      } else if (aN >= p.threshold) {
        s.phase = 'surge';
        s.dir = -1;
        s.vel = 0;
        s.peak = 0;
        s.time = 0;
        s.quiet = 0;
      }
    }

    if (s.phase === 'surge') {
      s.time += stepDt;
      s.vel += aN * stepDt;
      const speed = s.dir === 1 ? -s.vel : s.vel;
      if (speed > s.peak) s.peak = speed;
      const reversed = s.dir === 1 ? aN >= p.quiet : aN <= -p.quiet;
      const tooLong = s.time >= p.maxSurge;
      if (reversed || tooLong) {
        if (s.time >= p.minSurge && s.peak >= p.minPeak) {
          impulse = s.dir * s.peak * p.speedPerMps;
        }
        s.phase = 'cooldown';
        s.time = 0;
        s.quiet = 0;
        s.vel = 0;
      }
    } else if (s.phase === 'cooldown') {
      s.time += stepDt;
      if (calm) s.quiet += stepDt;
      else s.quiet = 0;
      if (s.quiet >= p.settle || s.time >= 0.7) {
        s.phase = 'idle';
        s.dir = 0;
        s.vel = 0;
        s.peak = 0;
        s.time = 0;
        s.quiet = 0;
      }
    }

    return { state: s, impulse: impulse };
  }

  /**
   * Kinetic friction. `impulse` is added first, then speed bleeds off so that
   * a push at maxSpeed stops in glideTime seconds. Slower speeds stop sooner.
   * The result never coasts past zero into the other direction on its own.
   */
  function integrateInertia(velocity, impulse, dt, opts) {
    const maxSpeed = Math.max(0.05, opts.maxSpeed);
    const glideTime = Math.max(0.05, opts.glideTime);
    let v = clamp((finite(velocity) ? velocity : 0) + (finite(impulse) ? impulse : 0), -maxSpeed, maxSpeed);
    const stepDt = dt > 0 ? dt : 0;
    const drop = (maxSpeed / glideTime) * stepDt;
    if (Math.abs(v) <= drop) return 0;
    return v - Math.sign(v) * drop;
  }

  function freshDebug(platform) {
    return {
      aN: 0,
      joltPhase: 'idle',
      joltDir: 0,
      lastImpulse: 0,
      lastJolt: 'none',
      speed: 0,
      yawBodyDeg: 0,
      yawGameDeg: 0,
      rollDeg: 0,
      pitchDeg: 0,
      aimDeg: 0,
      neutralDeg: 0,
      biasDeg: 0,
      biasX: 0,
      biasY: 0,
      biasZ: 0,
      drift: 'ok',
      convention: 'chrome-deg+',
      up: { x: 0, y: GRAVITY, z: 0 },
      screenAngle: 0,
      platform: platform || 'android',
      ready: false
    };
  }

  function sameSavedNumber(a, b) {
    const n = typeof a === 'number' ? a : parseFloat(a);
    return finite(n) && Math.abs(n - b) < 0.001;
  }

  /**
   * Turn a settings object from localStorage into the V2.8 settings.
   * Version 1 (V2.7) kept an absolute pitch sign of +1, which is the
   * direction Val found backwards. That sign is flipped once. An invert
   * flag stored relative to the old default is left as-is, so after the
   * default itself flips the flag still means "opposite of the default".
   * max speed 1.25, glide 1.5 s, and speed scale 1 are the V2.7 defaults
   * and become the new defaults. Any other saved number is kept.
   * A version 2 object is not flipped again.
   */
  function migrateSettings(saved) {
    const fresh = {
      settingsVersion: SETTINGS_VERSION,
      joltSensitivity: DEFAULT_TUNING.joltSensitivity,
      maxSpeed: DEFAULT_TUNING.maxSpeed,
      glideTime: DEFAULT_TUNING.glideTime,
      turnGain: DEFAULT_TUNING.turnGain,
      aimGain: DEFAULT_TUNING.aimGain,
      speedPerMps: DEFAULT_TUNING.speedPerMps,
      invertPitch: false,
      pitchSign: DEFAULT_TUNING.pitchSign,
      motionPanelOpen: false,
      showMoveButtons: false
    };
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return fresh;

    const version = finite(saved.settingsVersion) ? saved.settingsVersion : (finite(parseFloat(saved.settingsVersion)) ? parseFloat(saved.settingsVersion) : 1);
    const out = {
      settingsVersion: SETTINGS_VERSION,
      joltSensitivity: fresh.joltSensitivity,
      maxSpeed: fresh.maxSpeed,
      glideTime: fresh.glideTime,
      turnGain: fresh.turnGain,
      aimGain: fresh.aimGain,
      speedPerMps: fresh.speedPerMps,
      invertPitch: false,
      pitchSign: fresh.pitchSign,
      motionPanelOpen: false,
      showMoveButtons: false
    };
    const passthrough = ['quality', 'showSensorDebug', 'sfx', 'showTouch'];
    const numbers = ['joltSensitivity', 'maxSpeed', 'glideTime', 'turnGain', 'aimGain', 'speedPerMps', 'sens', 'fov'];
    for (let i = 0; i < numbers.length; i++) {
      const key = numbers[i];
      if (saved[key] === undefined || saved[key] === null || saved[key] === '') continue;
      const n = typeof saved[key] === 'number' ? saved[key] : parseFloat(saved[key]);
      if (finite(n)) out[key] = n;
    }
    for (let i = 0; i < passthrough.length; i++) {
      const key = passthrough[i];
      if (saved[key] !== undefined) out[key] = saved[key];
    }
    if (typeof saved.motionPanelOpen === 'boolean') out.motionPanelOpen = saved.motionPanelOpen;
    if (typeof saved.showMoveButtons === 'boolean') out.showMoveButtons = saved.showMoveButtons;
    /* mobileMode ('stick' or 'imu') is ignored. Phone play is motion only. */

    if (version >= SETTINGS_VERSION) {
      out.invertPitch = !!saved.invertPitch;
      out.pitchSign = out.invertPitch ? 1 : -1;
      return out;
    }

    if (saved.pitchSign === 1 || saved.pitchSign === -1 || saved.pitchSign === '1' || saved.pitchSign === '-1') {
      const flipped = -Number(saved.pitchSign);
      out.pitchSign = flipped;
      out.invertPitch = flipped === 1;
    } else if (typeof saved.invertPitch === 'boolean') {
      out.invertPitch = saved.invertPitch;
      out.pitchSign = saved.invertPitch ? 1 : -1;
    } else {
      out.invertPitch = false;
      out.pitchSign = -1;
    }

    if (sameSavedNumber(saved.maxSpeed, V27_TUNING.maxSpeed)) out.maxSpeed = DEFAULT_TUNING.maxSpeed;
    if (sameSavedNumber(saved.glideTime, V27_TUNING.glideTime)) out.glideTime = DEFAULT_TUNING.glideTime;
    if (saved.speedPerMps === undefined || saved.speedPerMps === null || sameSavedNumber(saved.speedPerMps, V27_TUNING.speedPerMps)) {
      out.speedPerMps = DEFAULT_TUNING.speedPerMps;
    }
    return out;
  }

  /**
   * Fold one motion step into the view, the same way the playing loop does.
   * Yaw is a running sum of deltas. Pitch comes from the controller once it
   * is ready, plus an optional aim offset, and is clamped.
   */
  function applyViewMotion(view, motion) {
    const src = view || {};
    const m = motion || {};
    const limit = finite(src.pitchLimit) ? src.pitchLimit : 0.55;
    let pitch = src.pitch || 0;
    let roll = src.roll || 0;
    if (m.ready) {
      pitch = clamp((m.pitch || 0) + (src.aimOffsetPitch || 0), -limit, limit);
      roll = m.roll || 0;
    }
    return {
      yaw: (src.yaw || 0) + (m.deltaYaw || 0),
      pitch: pitch,
      roll: roll,
      aimOffsetPitch: src.aimOffsetPitch || 0,
      pitchLimit: limit,
      velF: m.velF || 0
    };
  }

  function createPhoneMotion(options) {
    const opts = options || {};
    let tuning = {
      joltSensitivity: DEFAULT_TUNING.joltSensitivity,
      maxSpeed: DEFAULT_TUNING.maxSpeed,
      glideTime: DEFAULT_TUNING.glideTime,
      turnGain: DEFAULT_TUNING.turnGain,
      aimGain: DEFAULT_TUNING.aimGain,
      aimLimit: DEFAULT_TUNING.aimLimit,
      speedPerMps: DEFAULT_TUNING.speedPerMps,
      pitchSign: DEFAULT_TUNING.pitchSign,
      invertPitch: DEFAULT_TUNING.invertPitch
    };
    applyTuning(opts);

    const platformDefault = opts.platform || detectMotionPlatform(opts.navigator);
    const getScreenAngle = opts.getScreenAngle || readScreenAngle;
    const onJolt = typeof opts.onJolt === 'function' ? opts.onJolt : function () {};

    const BIAS_FAST_RAW = 0.05;
    const BIAS_FLAT_MAX = 0.35;
    const FLAT_HOLD = 1.7;
    const FLAT_TOL = 0.03;
    const BIAS_RANGE = 0.22;
    let units = 'mps2';
    let unitsLocked = false;
    let up = null;
    let bias = { x: 0, y: 0, z: 0 };
    let stillFor = 0;
    let lastMs = null;
    let filteredOmega = { x: 0, y: 0, z: 0 };
    let specificFiltered = null;
    let linGate = 0;
    let flatAnchor = null;
    let flatFor = 0;
    let convention = RATE_CONVENTIONS[0];
    let conventionLocked = false;
    let conventionScores = RATE_CONVENTIONS.map(function (c) {
      return { id: c.id, order: c.order, unit: c.unit, sign: c.sign, errSum: 0, w: 0 };
    });
    let prevMeasured = null;
    let driftState = 'ok';
    let calLeft = 0;
    let phantomFor = 0;
    let recalAttempts = 0;
    let holdStillFor = 0;
    let sensorLog = [];
    let filteredAN = 0;
    let jolt = createJoltState();
    let vel = 0;
    let pendingImpulse = 0;
    let pendingYaw = 0;
    let yawBody = 0;
    let yawGame = 0;
    let neutralPitch = null;
    let targetRoll = 0;
    let roll = 0;
    let targetPitch = 0;
    let pitch = 0;
    let ready = false;
    let debug = freshDebug(platformDefault);
    let lastJoltName = 'none';
    let lastImpulse = 0;

    function applyTuning(partial) {
      if (!partial) return;
      if (finite(partial.joltSensitivity)) tuning.joltSensitivity = clamp(partial.joltSensitivity, 0.35, 2.5);
      if (finite(partial.maxSpeed)) tuning.maxSpeed = clamp(partial.maxSpeed, 0.2, 2.4);
      if (finite(partial.glideTime)) tuning.glideTime = clamp(partial.glideTime, 0.2, 4);
      if (finite(partial.turnGain)) tuning.turnGain = clamp(partial.turnGain, 0.2, 12);
      if (finite(partial.aimGain)) tuning.aimGain = clamp(partial.aimGain, 0, 3);
      if (finite(partial.aimLimit)) tuning.aimLimit = clamp(partial.aimLimit, 0.1, 1.2);
      if (finite(partial.speedPerMps)) tuning.speedPerMps = clamp(partial.speedPerMps, 0.2, 3);
      if (typeof partial.invertPitch === 'boolean') {
        tuning.invertPitch = partial.invertPitch;
        tuning.pitchSign = partial.invertPitch ? 1 : -1;
      } else if (partial.pitchSign === 1 || partial.pitchSign === -1) {
        tuning.pitchSign = partial.pitchSign;
        tuning.invertPitch = partial.pitchSign === 1;
      }
    }

    function inertiaOpts() {
      return { maxSpeed: tuning.maxSpeed, glideTime: tuning.glideTime };
    }

    function captureNeutral() {
      if (!up) return;
      neutralPitch = screenPitchFromUp(up);
      targetPitch = 0;
      pitch = 0;
      debug.neutralDeg = neutralPitch * 180 / Math.PI;
    }

    function noteUnits(mag) {
      if (unitsLocked) return;
      if (mag > 4) {
        units = 'mps2';
        unitsLocked = true;
      } else if (mag > 0.65 && mag < 2.3) {
        units = 'g';
        unitsLocked = true;
      }
    }

    function blendVec(prev, next, dt, tau) {
      if (!next) return prev;
      if (!prev || !(dt > 0) || !(tau > 0)) return { x: next.x, y: next.y, z: next.z };
      const a = 1 - Math.exp(-dt / tau);
      return {
        x: prev.x + (next.x - prev.x) * a,
        y: prev.y + (next.y - prev.y) * a,
        z: prev.z + (next.z - prev.z) * a
      };
    }

    function learnBias(target, dt, tau) {
      if (!target || !(dt > 0) || !(tau > 0)) return;
      const a = 1 - Math.exp(-dt / tau);
      bias = {
        x: bias.x + (target.x - bias.x) * a,
        y: bias.y + (target.y - bias.y) * a,
        z: bias.z + (target.z - bias.z) * a
      };
    }

    function considerConvention() {
      if (conventionLocked) return;
      let best = null;
      let second = null;
      for (let i = 0; i < conventionScores.length; i++) {
        const c = conventionScores[i];
        if (c.w < 0.16) continue;
        const mean = c.errSum / c.w;
        const row = { c: c, mean: mean };
        if (!best || mean < best.mean) {
          second = best;
          best = row;
        } else if (!second || mean < second.mean) {
          second = row;
        }
      }
      if (!best || best.mean > 0.09) return;
      if (second && best.mean > second.mean * 0.55) return;
      convention = best.c;
      conventionLocked = true;
    }

    function scoreConvention(rate, measured, dt) {
      if (!prevMeasured || !(dt > 0) || !measured) {
        prevMeasured = measured || prevMeasured;
        return;
      }
      const moved = angleBetween(prevMeasured, measured);
      if (moved > 0.0015) {
        for (let i = 0; i < conventionScores.length; i++) {
          const c = conventionScores[i];
          const w = omegaFromRate(rate, c) || { x: 0, y: 0, z: 0 };
          const predicted = rotateWorldVector(prevMeasured, w, dt);
          const err = angleBetween(predicted, measured);
          c.errSum += err * moved;
          c.w += moved;
        }
        considerConvention();
      }
      prevMeasured = measured;
    }

    function pushLog(nowMs, ag, rate) {
      const t = Math.round(nowMs) / 1000;
      const num = function (v) {
        return finite(v) ? Math.round(v * 100) / 100 : 0;
      };
      const accel = ag || {};
      const gyro = rate || {};
      sensorLog.push([
        Math.round(t * 1000) / 1000,
        num(accel.x), num(accel.y), num(accel.z),
        num(gyro.alpha), num(gyro.beta), num(gyro.gamma)
      ]);
      const cutoff = t - 10;
      while (sensorLog.length && sensorLog[0][0] < cutoff) sensorLog.shift();
    }

    function triggerRecal() {
      if (driftState === 'hold' || driftState === 'calibrating') return;
      if (recalAttempts >= 1) {
        driftState = 'hold';
        pendingYaw = 0;
        holdStillFor = 0;
        return;
      }
      recalAttempts += 1;
      bias = { x: 0, y: 0, z: 0 };
      pendingYaw = 0;
      calLeft = 1;
      driftState = 'calibrating';
      phantomFor = 0;
    }

    function clearBiasTrack() {
      bias = { x: 0, y: 0, z: 0 };
      pendingYaw = 0;
      yawBody = 0;
      yawGame = 0;
      filteredOmega = { x: 0, y: 0, z: 0 };
      flatAnchor = { x: 0, y: 0, z: 0 };
      flatFor = 0;
      phantomFor = 0;
      holdStillFor = 0;
      stillFor = 0;
    }

    function beginAutoCal() {
      clearBiasTrack();
      calLeft = 1;
      driftState = 'calibrating';
      recalAttempts = 0;
    }

    function recenterHeading() {
      clearBiasTrack();
      calLeft = 0.45;
      driftState = 'calibrating';
      recalAttempts = 0;
    }

    function feedSample(sample, nowMs) {
      if (!sample || !finite(nowMs)) return;
      let dt = 0;
      if (lastMs != null) {
        dt = (nowMs - lastMs) / 1000;
        if (!(dt > 0)) dt = 0;
        else if (dt > 0.1) dt = 0.1;
      }
      lastMs = nowMs;

      const platform = sample.platform || platformDefault;
      const screenAngle = finite(sample.screenAngle) ? sample.screenAngle : (getScreenAngle() || 0);
      const ag = sample.accelerationIncludingGravity;
      if (ag && finite(ag.x) && finite(ag.y) && finite(ag.z) && !unitsLocked) {
        const sign = platform === 'ios' ? -1 : 1;
        noteUnits(Math.hypot(sign * ag.x, sign * ag.y, sign * ag.z));
      }
      const specific = normalizeSpecificForce(ag, platform, units);
      pushLog(nowMs, ag, sample.rotationRate);

      if (specific) {
        const mag = hypot3(specific);
        if (mag > GRAVITY * 0.75 && mag < GRAVITY * 1.25) scoreConvention(sample.rotationRate, normalize(specific), dt);
      }
      const omegaRaw = omegaFromRate(sample.rotationRate, convention);

      if (!up) {
        if (!specific) return;
        const mag = hypot3(specific);
        if (mag < GRAVITY * 0.55 || mag > GRAVITY * 1.45) return;
        up = scale(normalize(specific), GRAVITY);
        ready = true;
      }

      if (omegaRaw) filteredOmega = blendVec(filteredOmega, omegaRaw, dt, 0.55);
      if (specific) specificFiltered = blendVec(specificFiltered, specific, dt, 0.2);
      const linearPreview = specific ? sub(specific, up) : { x: 0, y: 0, z: 0 };
      const linNow = hypot3(linearPreview);
      const linSmooth = specificFiltered ? hypot3(sub(specificFiltered, up)) : linNow;
      linGate = lowPass(linGate, linNow, dt, 0.05);
      const rawMag = omegaRaw ? hypot3(omegaRaw) : 0;
      const magF = hypot3(filteredOmega);

      if (!flatAnchor) flatAnchor = { x: filteredOmega.x, y: filteredOmega.y, z: filteredOmega.z };
      if (hypot3(sub(filteredOmega, flatAnchor)) > FLAT_TOL) {
        flatAnchor = { x: filteredOmega.x, y: filteredOmega.y, z: filteredOmega.z };
        flatFor = 0;
      } else if (linSmooth < 1.1) flatFor += dt;
      else flatFor = 0;

      const accelQuiet = linSmooth < 0.85;
      if (rawMag < BIAS_FAST_RAW && magF < BIAS_FAST_RAW && accelQuiet) stillFor += dt;
      else stillFor = 0;

      let learnTau = 0;
      let suppressYaw = false;
      if (calLeft > 0) {
        calLeft -= dt;
        const userTurn = magF > 0.25 && flatFor < 0.4;
        if (userTurn) calLeft = 0;
        else if (linSmooth < 1.3) learnTau = 0.28;
        suppressYaw = calLeft > 0;
        if (calLeft <= 0 && driftState === 'calibrating') driftState = 'ok';
      } else if (driftState === 'hold') {
        suppressYaw = true;
        if (rawMag < 0.12 && linSmooth < 0.9) holdStillFor += dt;
        else holdStillFor = 0;
        if (holdStillFor > 0.12 && linSmooth < 1.2) learnTau = 0.3;
        if (holdStillFor >= 1) {
          driftState = 'ok';
          holdStillFor = 0;
          recalAttempts = 0;
          phantomFor = 0;
          suppressYaw = false;
        }
      } else if (stillFor >= STILL_HOLD) learnTau = BIAS_TAU;
      else if (flatFor >= FLAT_HOLD && magF < BIAS_FLAT_MAX && linSmooth < 1.1) learnTau = 0.75;

      if (learnTau) learnBias(filteredOmega, dt, learnTau);

      if (driftState === 'ok' && hypot3(bias) > BIAS_RANGE) triggerRecal();

      const omega = omegaRaw ? sub(omegaRaw, bias) : { x: 0, y: 0, z: 0 };
      if (specific) up = stepGravity(up, specific, omega, dt, { tau: GRAVITY_TAU });
      else up = stepGravity(up, null, omega, dt, { tau: GRAVITY_TAU });

      const linear = specific ? sub(specific, up) : { x: 0, y: 0, z: 0 };
      const aNRaw = linear.z;
      filteredAN = lowPass(filteredAN, aNRaw, dt, AN_TAU);
      const stepped = stepJolt(jolt, filteredAN, dt, joltParamsForSensitivity(tuning.joltSensitivity, tuning.speedPerMps));
      jolt = stepped.state;
      if (stepped.impulse !== 0) {
        pendingImpulse += stepped.impulse;
        lastImpulse = stepped.impulse;
        lastJoltName = stepped.impulse > 0 ? 'forward' : 'back';
        onJolt(lastJoltName, stepped.impulse);
      }

      yawBody = omegaRaw ? verticalYawRate(omega, up) : 0;
      if (Math.abs(yawBody) < YAW_DEADZONE) yawBody = 0;
      if (linGate > 3.2) yawBody = 0;
      if (suppressYaw) yawBody = 0;
      yawGame = yawBody * tuning.turnGain;
      if (dt > 0) pendingYaw += yawGame * dt;

      if (driftState === 'ok' && Math.abs(yawBody) > 0.035 && rawMag < 0.03 && accelQuiet) phantomFor += dt;
      else phantomFor = Math.max(0, phantomFor - dt * 0.5);
      if (driftState === 'ok' && phantomFor > 0.6) triggerRecal();

      const mathRoll = screenRollFromUp(up, screenAngle);
      if (mathRoll != null) targetRoll = mathRoll;
      const absPitch = screenPitchFromUp(up);
      if (neutralPitch == null && stillFor >= 0.18 && driftState !== 'hold') captureNeutral();
      if (neutralPitch == null) targetPitch = 0;
      else targetPitch = clamp((absPitch - neutralPitch) * tuning.aimGain * tuning.pitchSign, -tuning.aimLimit, tuning.aimLimit);

      const toDeg = 180 / Math.PI;
      debug = {
        aN: filteredAN,
        joltPhase: jolt.phase,
        joltDir: jolt.dir,
        lastImpulse: lastImpulse,
        lastJolt: lastJoltName,
        speed: vel,
        yawBodyDeg: yawBody * toDeg,
        yawGameDeg: yawGame * toDeg,
        rollDeg: (mathRoll == null ? targetRoll : mathRoll) * toDeg,
        pitchDeg: absPitch * toDeg,
        aimDeg: pitch * toDeg,
        neutralDeg: neutralPitch == null ? 0 : neutralPitch * toDeg,
        biasDeg: hypot3(bias) * toDeg,
        biasX: bias.x * toDeg,
        biasY: bias.y * toDeg,
        biasZ: bias.z * toDeg,
        drift: driftState,
        convention: convention.id,
        up: { x: up.x, y: up.y, z: up.z },
        screenAngle: screenAngle,
        platform: platform,
        ready: ready
      };
    }

    function step(dt) {
      const stepDt = finite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
      if (pendingImpulse !== 0 || stepDt > 0) {
        vel = integrateInertia(vel, pendingImpulse, stepDt, inertiaOpts());
        pendingImpulse = 0;
      }
      const deltaYaw = pendingYaw;
      pendingYaw = 0;
      roll = dampAngle(roll, targetRoll, stepDt, ROLL_TAU);
      pitch = damp(pitch, targetPitch, stepDt, PITCH_TAU);
      debug.speed = vel;
      debug.aimDeg = pitch * 180 / Math.PI;
      return {
        velF: vel,
        deltaYaw: deltaYaw,
        yawRate: yawGame,
        yawRateDeg: yawGame * 180 / Math.PI,
        roll: CAMERA_ROLL_SIGN * roll,
        pitch: pitch,
        ready: ready,
        drift: driftState,
        debug: debug
      };
    }

    function stop() {
      vel = 0;
      pendingImpulse = 0;
      jolt = createJoltState();
      filteredAN = 0;
      yawBody = 0;
      yawGame = 0;
      debug.speed = 0;
      debug.joltPhase = 'idle';
      debug.aN = 0;
    }

    function reset() {
      stop();
      units = 'mps2';
      unitsLocked = false;
      up = null;
      bias = { x: 0, y: 0, z: 0 };
      stillFor = 0;
      lastMs = null;
      pendingYaw = 0;
      filteredOmega = { x: 0, y: 0, z: 0 };
      specificFiltered = null;
      linGate = 0;
      flatAnchor = null;
      flatFor = 0;
      convention = RATE_CONVENTIONS[0];
      conventionLocked = false;
      conventionScores = RATE_CONVENTIONS.map(function (c) {
        return { id: c.id, order: c.order, unit: c.unit, sign: c.sign, errSum: 0, w: 0 };
      });
      prevMeasured = null;
      driftState = 'ok';
      calLeft = 0;
      phantomFor = 0;
      recalAttempts = 0;
      holdStillFor = 0;
      sensorLog = [];
      neutralPitch = null;
      targetRoll = 0;
      roll = 0;
      targetPitch = 0;
      pitch = 0;
      ready = false;
      lastJoltName = 'none';
      lastImpulse = 0;
      debug = freshDebug(platformDefault);
    }

    function calibrate() {
      captureNeutral();
      pitch = 0;
      targetPitch = 0;
    }

    return {
      feedSample: feedSample,
      step: step,
      stop: stop,
      reset: reset,
      calibrate: calibrate,
      beginAutoCal: beginAutoCal,
      recenterHeading: recenterHeading,
      getSensorLog: function () {
        return JSON.stringify({
          v: VERSION,
          n: sensorLog.length,
          convention: convention.id,
          bias: [
            Math.round(bias.x * 10000) / 10000,
            Math.round(bias.y * 10000) / 10000,
            Math.round(bias.z * 10000) / 10000
          ],
          drift: driftState,
          s: sensorLog
        });
      },
      setTuning: applyTuning,
      getDebug: function () { return debug; },
      getTuning: function () {
        return {
          joltSensitivity: tuning.joltSensitivity,
          maxSpeed: tuning.maxSpeed,
          glideTime: tuning.glideTime,
          turnGain: tuning.turnGain,
          aimGain: tuning.aimGain,
          aimLimit: tuning.aimLimit,
          speedPerMps: tuning.speedPerMps,
          pitchSign: tuning.pitchSign,
          invertPitch: tuning.invertPitch
        };
      }
    };
  }

  return {
    VERSION: VERSION,
    SETTINGS_VERSION: SETTINGS_VERSION,
    SETTINGS_KEY: SETTINGS_KEY,
    V27_TUNING: V27_TUNING,
    GRAVITY: GRAVITY,
    DEFAULT_TUNING: DEFAULT_TUNING,
    CAMERA_ROLL_SIGN: CAMERA_ROLL_SIGN,
    migrateSettings: migrateSettings,
    clamp: clamp,
    damp: damp,
    dampAngle: dampAngle,
    wrapAngle: wrapAngle,
    lowPass: lowPass,
    devicePlanarToScreen: devicePlanarToScreen,
    screenRollFromUp: screenRollFromUp,
    screenPitchFromUp: screenPitchFromUp,
    verticalYawRate: verticalYawRate,
    rotationRateToOmega: rotationRateToOmega,
    normalizeSpecificForce: normalizeSpecificForce,
    detectMotionPlatform: detectMotionPlatform,
    readScreenAngle: readScreenAngle,
    rotateWorldVector: rotateWorldVector,
    stepGravity: stepGravity,
    createJoltState: createJoltState,
    joltParamsForSensitivity: joltParamsForSensitivity,
    stepJolt: stepJolt,
    integrateInertia: integrateInertia,
    applyViewMotion: applyViewMotion,
    createPhoneMotion: createPhoneMotion
  };
});
