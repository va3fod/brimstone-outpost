/* Zoran's Doom shooter — game engine (pure logic, no DOM). Runs in the browser and in node for tests. */
(function (root) {
'use strict';
const LEVELS = root.BO_LEVELS || (typeof require !== 'undefined' ? require('./levels.js') : []);
const VERSION = 'V1.1';
const SAVE_KEY = 'brimstoneOutpostV1';

/* ---------------- constants ---------------- */
const TEX = ['brick', 'tech', 'rust', 'flesh', 'moss', 'wood', 'door', 'doorRed', 'doorBlue', 'doorYellow',
  'exitOff', 'exitOn', 'jamb', 'floorTile', 'floorGrate', 'floorDirt', 'floorRock', 'ceilPanel', 'ceilDark', 'ceilRock', 'exitSealed'];
const TID = {}; TEX.forEach((n, i) => { TID[n] = i; });
const WALL_CHARS = { '#': 'brick', '%': 'tech', '&': 'rust', '$': 'flesh', '@': 'moss', '=': 'wood' };
const K_EMPTY = 0, K_WALL = 1, K_DOOR = 2, K_EXIT = 3;
const ENEMY_CHARS = { z: 'grunt', Z: 'gunner', i: 'fiend', d: 'maw', K: 'warlord' };
const ITEM_CHARS = { h: 'stim', H: 'medkit', u: 'orb', a: 'vest', A: 'plate', m: 'clip', M: 'ammobox', s: 'shells', e: 'shellbox',
  o: 'rocket', O: 'rocketbox', g: 'shotgun', c: 'chaingun', L: 'launcher', r: 'keyRed', b: 'keyBlue', y: 'keyYellow', k: 'backpack' };
const DECOR_CHARS = { l: 'lamp', t: 'torch', p: 'pillar', n: 'barrel' };
const DOOR_CHARS = { D: null, R: 'red', B: 'blue', Y: 'yellow', '?': null };
const KEY_OF_ITEM = { keyRed: 'red', keyBlue: 'blue', keyYellow: 'yellow' };

const ENEMY = {
  grunt:   { name: 'Grunt',   hp: 20,  speed: 1.7, r: 0.3,  h: 0.92, pain: 0.78, kind: 'hitscan', pellets: 1, spread: 0.07, dmg: [3, 15], cd: [1.0, 2.6], range: 16, drop: 'clip' },
  gunner:  { name: 'Gunner',  hp: 30,  speed: 1.7, r: 0.3,  h: 0.92, pain: 0.66, kind: 'hitscan', pellets: 3, spread: 0.1, dmg: [3, 15], cd: [1.3, 2.8], range: 13, drop: 'shotgun' },
  fiend:   { name: 'Fiend',   hp: 60,  speed: 1.9, r: 0.32, h: 0.96, pain: 0.78, kind: 'proj', proj: 'fireball', melee: [3, 24], cd: [1.2, 2.6], range: 18 },
  maw:     { name: 'Maw',     hp: 150, speed: 3.1, r: 0.4,  h: 0.86, pain: 0.7,  kind: 'melee', melee: [4, 40], cd: [0.5, 1.0], range: 1.4 },
  warlord: { name: 'Warlord', hp: 600, speed: 1.5, r: 0.55, h: 1.55, pain: 0.06, kind: 'proj', proj: 'hellrocket', burst: 3, cd: [1.0, 2.0], range: 24, boss: true, noSplash: true }
};
const PROJ = {
  fireball: { speed: 6.5, dmg: [3, 24], r: 0.16, splash: 0 },
  rocket:   { speed: 12, dmg: [20, 160], r: 0.16, splash: 2.2, splashDmg: 128 },
  hellrocket: { speed: 8.5, dmg: [10, 50], r: 0.18, splash: 1.8, splashDmg: 70 }
};
const WEAPONS = [
  { id: 'fist',     name: 'Fist',              slot: 1, ammo: null,      rate: 0.48, kind: 'melee',   dmg: [2, 20], range: 1.35 },
  { id: 'pistol',   name: 'Sidearm',           slot: 2, ammo: 'bullets', rate: 0.36, kind: 'hitscan', pellets: 1, spread: 0.045, dmg: [5, 15] },
  { id: 'shotgun',  name: 'Scattergun',        slot: 3, ammo: 'shells',  rate: 0.92, kind: 'hitscan', pellets: 7, spread: 0.09, dmg: [5, 15] },
  { id: 'chaingun', name: 'Rotary Gun',        slot: 4, ammo: 'bullets', rate: 0.115, kind: 'hitscan', pellets: 1, spread: 0.05, dmg: [5, 15] },
  { id: 'launcher', name: 'Rocket Launcher',   slot: 5, ammo: 'rockets', rate: 0.8,  kind: 'proj', proj: 'rocket' }
];
const DIFFS = [
  { id: 'recruit', name: 'Recruit', blurb: 'Gentle: half damage, double ammo, fewer foes.', dmgTaken: 0.5, ammoMul: 2, enemySpeed: 0.9, cdMul: 1.35, thin: true, extras: false, projMul: 0.9 },
  { id: 'soldier', name: 'Soldier', blurb: 'The classic challenge.', dmgTaken: 1, ammoMul: 1, enemySpeed: 1, cdMul: 1, thin: false, extras: false, projMul: 1 },
  { id: 'veteran', name: 'Veteran', blurb: 'More foes, faster trigger fingers.', dmgTaken: 1, ammoMul: 1, enemySpeed: 1.1, cdMul: 0.85, thin: false, extras: true, projMul: 1.1 },
  { id: 'inferno', name: 'Inferno', blurb: 'Fast, furious, merciless.', dmgTaken: 1.5, ammoMul: 1.5, enemySpeed: 1.35, cdMul: 0.6, thin: false, extras: true, projMul: 1.45 }
];
const MAX_AMMO = { bullets: 200, shells: 50, rockets: 50 };

/* ---------------- utils ---------------- */
function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function randRange(rng, r) { return r[0] + Math.floor(rng() * (r[1] - r[0] + 1)); }

/* ---------------- level parsing & validation ---------------- */
function parseLevel(def) {
  const errors = [];
  const rows = def.map; const h = rows.length; const w = Math.max(...rows.map(r => r.length));
  rows.forEach((r, y) => { if (r.length !== w) errors.push(`row ${y} has length ${r.length}, expected ${w}`); });
  const N = w * h;
  const L = { name: def.name, w, h, kind: new Uint8Array(N), tex: new Uint8Array(N), doorAt: new Int16Array(N).fill(-1), doors: [],
    exits: [], start: null, spawns: [], sky: new Uint8Array(N), floorTex: TID[def.floor] != null ? TID[def.floor] : TID.floorTile,
    ceilTex: TID[def.ceil] != null ? TID[def.ceil] : TID.ceilPanel, ambient: def.ambient != null ? def.ambient : 0.55, lights: [],
    par: def.par || 120, intro: def.intro || '', bossExit: !!def.bossExit, hard: def.hard || [] };
  let starts = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x] || ' '; const i = y * w + x;
    if (WALL_CHARS[ch]) { L.kind[i] = K_WALL; L.tex[i] = TID[WALL_CHARS[ch]]; }
    else if (ch === ' ') { L.kind[i] = K_WALL; L.tex[i] = TID.brick; }
    else if (ch in DOOR_CHARS) {
      L.kind[i] = K_DOOR; L.doorAt[i] = L.doors.length;
      L.doors.push({ x, y, idx: i, key: DOOR_CHARS[ch], secret: ch === '?', horiz: true, tex: 0 });
    } else if (ch === 'X') { L.kind[i] = K_EXIT; L.tex[i] = TID.exitOff; L.exits.push(i); }
    else {
      L.kind[i] = K_EMPTY;
      if (ch === 'P') { starts++; L.start = { x: x + 0.5, y: y + 0.5, a: (def.angle || 0) * Math.PI / 180 }; }
      else if (ENEMY_CHARS[ch]) L.spawns.push({ kind: 'enemy', type: ENEMY_CHARS[ch], x, y });
      else if (ITEM_CHARS[ch]) L.spawns.push({ kind: 'item', type: ITEM_CHARS[ch], x, y });
      else if (DECOR_CHARS[ch]) L.spawns.push({ kind: 'decor', type: DECOR_CHARS[ch], x, y });
      else if (ch !== '.') errors.push(`unknown char '${ch}' at ${x},${y}`);
    }
  }
  if (starts !== 1) errors.push(`expected exactly one start P, found ${starts}`);
  const solidAt = (x, y) => x < 0 || y < 0 || x >= w || y >= h || L.kind[y * w + x] === K_WALL || L.kind[y * w + x] === K_EXIT;
  for (const d of L.doors) {
    const lr = solidAt(d.x - 1, d.y) && solidAt(d.x + 1, d.y), ud = solidAt(d.x, d.y - 1) && solidAt(d.x, d.y + 1);
    if (lr && !ud) d.horiz = true; else if (ud && !lr) d.horiz = false;
    else errors.push(`door at ${d.x},${d.y} needs walls on exactly two opposite sides`);
    if (d.secret) {
      const nb = d.horiz ? [[d.x - 1, d.y], [d.x + 1, d.y]] : [[d.x, d.y - 1], [d.x, d.y + 1]];
      let t = TID.brick; for (const [nx, ny] of nb) { const j = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && L.kind[j] === K_WALL) { t = L.tex[j]; break; } }
      d.tex = t;
    } else d.tex = d.key === 'red' ? TID.doorRed : d.key === 'blue' ? TID.doorBlue : d.key === 'yellow' ? TID.doorYellow : TID.door;
  }
  for (const r of def.sky || []) for (let y = r[1]; y <= r[3]; y++) for (let x = r[0]; x <= r[2]; x++) if (x >= 0 && y >= 0 && x < w && y < h) L.sky[y * w + x] = 1;
  for (const s of L.spawns) if (s.kind === 'decor' && (s.type === 'lamp' || s.type === 'torch')) L.lights.push({ x: s.x + 0.5, y: s.y + 0.5, power: s.type === 'lamp' ? 0.55 : 0.5, flicker: s.type === 'torch' });
  return { level: L, errors };
}

function isBlockedDecor(type) { return type === 'lamp' || type === 'torch' || type === 'pillar'; }

/* BFS over a parsed level for the player. keys: Set of colors. Returns Uint8Array of reached cells. */
function reachable(L, from, keys, opts) {
  opts = opts || {};
  const N = L.w * L.h, seen = new Uint8Array(N), q = new Int32Array(N);
  const blocked = new Uint8Array(N);
  for (const s of L.spawns) if (s.kind === 'decor' && isBlockedDecor(s.type)) blocked[s.y * L.w + s.x] = 1;
  let qh = 0, qt = 0; seen[from] = 1; q[qt++] = from;
  while (qh < qt) {
    const c = q[qh++], cx = c % L.w, cy = (c / L.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
      const n = ny * L.w + nx; if (seen[n] || blocked[n]) continue;
      const k = L.kind[n];
      if (k === K_EMPTY) { seen[n] = 1; q[qt++] = n; }
      else if (k === K_DOOR) {
        const d = L.doors[L.doorAt[n]];
        if (d.secret && opts.noSecrets) continue;
        if (d.key && !keys.has(d.key)) continue;
        seen[n] = 1; q[qt++] = n;
      }
    }
  }
  return seen;
}

/* Solves a level: collects keys in a valid order and checks the exit can be reached. */
function solveLevel(L) {
  const startIdx = Math.floor(L.start.y) * L.w + Math.floor(L.start.x);
  const keys = new Set(), order = [];
  let reach;
  for (let guard = 0; guard < 5; guard++) {
    reach = reachable(L, startIdx, keys, { noSecrets: true });
    let added = false;
    for (const s of L.spawns) if (s.kind === 'item' && KEY_OF_ITEM[s.type] && reach[s.y * L.w + s.x] && !keys.has(KEY_OF_ITEM[s.type])) { keys.add(KEY_OF_ITEM[s.type]); order.push(KEY_OF_ITEM[s.type]); added = true; }
    if (!added) break;
  }
  const full = reachable(L, startIdx, keys, {});
  const adj = i => { const x = i % L.w, y = (i / L.w) | 0; return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([a, b]) => a >= 0 && b >= 0 && a < L.w && b < L.h && reach[b * L.w + a] && L.kind[b * L.w + a] === K_EMPTY); };
  const exitReachable = L.exits.some(adj);
  const unreachable = L.spawns.filter(s => (s.kind !== 'decor') && !full[s.y * L.w + s.x]).map(s => `${s.type}@${s.x},${s.y}`);
  const secretsReachable = L.doors.filter(d => d.secret).every(d => full[d.idx]);
  return { exitReachable, keyOrder: order, unreachable, secretsReachable, reachNoSecrets: reach, reachAll: full };
}

function validateLevel(def) {
  const { level: L, errors } = parseLevel(def);
  if (errors.length) return errors;
  for (let x = 0; x < L.w; x++) for (const y of [0, L.h - 1]) if (L.kind[y * L.w + x] === K_EMPTY || L.kind[y * L.w + x] === K_DOOR) errors.push(`border open at ${x},${y}`);
  for (let y = 0; y < L.h; y++) for (const x of [0, L.w - 1]) if (L.kind[y * L.w + x] === K_EMPTY || L.kind[y * L.w + x] === K_DOOR) errors.push(`border open at ${x},${y}`);
  if (!L.exits.length) errors.push('no exit switch');
  const startIdx = Math.floor(L.start.y) * L.w + Math.floor(L.start.x);
  // locked doors need matching keys on the map
  for (const d of L.doors) if (d.key && !L.spawns.some(s => s.kind === 'item' && KEY_OF_ITEM[s.type] === d.key)) errors.push(`no ${d.key} key for door at ${d.x},${d.y}`);
  for (const ex of L.exits) { const x = ex % L.w, y = (ex / L.w) | 0; if (![[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([a, b]) => a >= 0 && b >= 0 && a < L.w && b < L.h && L.kind[b * L.w + a] === K_EMPTY)) errors.push(`exit at ${x},${y} has no floor next to it`); }
  for (const [x, y] of L.hard) if (L.kind[y * L.w + x] !== K_EMPTY || L.spawns.some(s => s.x === x && s.y === y)) errors.push(`hard spawn ${x},${y} not on a free floor cell`);
  const sol = solveLevel(L);
  if (!sol.exitReachable) errors.push('exit not reachable');
  if (sol.unreachable.length) errors.push('unreachable: ' + sol.unreachable.join(' '));
  if (!sol.secretsReachable) errors.push('a secret door is unreachable');
  if (!L.spawns.some(s => s.kind === 'enemy')) errors.push('no enemies');
  void startIdx;
  return errors;
}

/* ---------------- loadout / save ---------------- */
function defaultCarry() { return { hp: 100, armor: 0, armorClass: 0, ammo: { bullets: 50, shells: 0, rockets: 0 }, owned: [true, true, false, false, false], weapon: 1, backpack: false }; }
function kitForLevel(n) {
  const c = defaultCarry();
  if (n >= 1) { c.owned[2] = true; c.ammo.shells = 20; c.weapon = 2; }
  if (n >= 2) { c.owned[3] = true; c.ammo.bullets = 120; c.weapon = 3; c.armor = 50; c.armorClass = 1; }
  if (n >= 3) { c.ammo.shells = 30; c.armor = 100; }
  if (n >= 4) { c.owned[4] = true; c.ammo.rockets = 10; c.ammo.bullets = 150; }
  return c;
}
function sanitizeCarry(c) {
  if (!c || typeof c !== 'object') return null;
  const num = (v, a, b) => (typeof v === 'number' && isFinite(v)) ? clamp(Math.round(v), a, b) : null;
  const backpack = !!c.backpack, mul = backpack ? 2 : 1;
  const hp = num(c.hp, 1, 200), armor = num(c.armor, 0, 200), armorClass = num(c.armorClass, 0, 2);
  if (hp == null || armor == null || armorClass == null || !c.ammo || !Array.isArray(c.owned) || c.owned.length !== 5) return null;
  const ammo = {}; for (const k of Object.keys(MAX_AMMO)) { const v = num(c.ammo[k], 0, MAX_AMMO[k] * mul); if (v == null) return null; ammo[k] = v; }
  const owned = c.owned.map(Boolean); owned[0] = true; owned[1] = true;
  let weapon = num(c.weapon, 0, 4); if (weapon == null || !owned[weapon]) weapon = 1;
  return { hp, armor, armorClass: armor > 0 ? Math.max(1, armorClass) : 0, ammo, owned, weapon, backpack };
}
function defaultSave() { return { v: 1, unlocked: 0, diff: 1, cur: null, best: {}, settings: { mute: false, sens: 1, showFps: false, autoAim: true } }; }
function sanitizeSave(o) {
  if (!o || typeof o !== 'object' || o.v !== 1) return null;
  const s = defaultSave();
  if (typeof o.unlocked !== 'number' || !isFinite(o.unlocked)) return null;
  s.unlocked = clamp(Math.floor(o.unlocked), 0, LEVELS.length - 1);
  if (typeof o.diff === 'number' && o.diff >= 0 && o.diff < DIFFS.length) s.diff = Math.floor(o.diff);
  if (o.cur) {
    const lv = o.cur.level, df = o.cur.diff, carry = sanitizeCarry(o.cur.carry);
    if (typeof lv === 'number' && lv >= 0 && lv < LEVELS.length && typeof df === 'number' && df >= 0 && df < DIFFS.length && carry) s.cur = { level: Math.floor(lv), diff: Math.floor(df), carry };
  }
  if (o.best && typeof o.best === 'object') for (const k of Object.keys(o.best)) {
    const b = o.best[k], i = +k; if (!(i >= 0 && i < LEVELS.length) || !b || typeof b !== 'object') continue;
    const t = typeof b.time === 'number' && isFinite(b.time) && b.time > 0 ? b.time : null;
    if (t) s.best[i] = { time: t, kills: clamp(+b.kills || 0, 0, 100), items: clamp(+b.items || 0, 0, 100), secrets: clamp(+b.secrets || 0, 0, 100) };
  }
  if (o.settings && typeof o.settings === 'object') {
    s.settings.mute = !!o.settings.mute; s.settings.showFps = !!o.settings.showFps;
    s.settings.autoAim = o.settings.autoAim !== false;
    if (typeof o.settings.sens === 'number' && isFinite(o.settings.sens)) s.settings.sens = clamp(o.settings.sens, 0.3, 3);
  }
  return s;
}
function loadSave(storage) {
  let raw = null;
  try { raw = storage.getItem(SAVE_KEY); } catch (e) { return { save: defaultSave(), status: 'unavailable' }; }
  if (raw == null) return { save: defaultSave(), status: 'new' };
  try { const s = sanitizeSave(JSON.parse(raw)); if (!s) throw new Error('bad save'); return { save: s, status: 'ok' }; }
  catch (e) { try { storage.setItem(SAVE_KEY + '_corrupt', String(raw)); } catch (e2) { /* ignore */ } return { save: defaultSave(), status: 'corrupt' }; }
}
function writeSave(storage, save) { try { storage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch (e) { return false; } }

/* ---------------- world ---------------- */
function createWorld(levelIndex, diffIndex, carry, opts) {
  opts = opts || {};
  const def = LEVELS[levelIndex]; const { level: L } = parseLevel(def);
  const diff = DIFFS[diffIndex] || DIFFS[1];
  const c = sanitizeCarry(carry) || defaultCarry();
  const rng = makeRng(opts.seed != null ? opts.seed : (levelIndex + 1) * 7919 + diffIndex * 31);
  const W = {
    L, levelIndex, diffIndex, diff, rng, time: 0, events: [], done: false, exitT: 0, deadT: 0,
    doors: L.doors.map(d => Object.assign({}, d, { open: 0, state: 0, wait: 0, found: false })),
    exitOn: new Uint8Array(L.w * L.h), seen: new Uint8Array(L.w * L.h),
    actors: [], items: [], projs: [], parts: [], light: new Float32Array(L.w * L.h), baseLight: null, flickers: [],
    flow: new Int16Array(L.w * L.h).fill(-1), flowCell: -1, flowT: 0, blocked: new Uint8Array(L.w * L.h),
    stats: { kills: 0, totalKills: 0, items: 0, totalItems: 0, secrets: 0, totalSecrets: L.doors.filter(d => d.secret).length, time: 0 },
    autoAim: opts.autoAim !== false, cheats: { god: false, ammo: false }, startCarry: JSON.parse(JSON.stringify(c)), bossAlive: false, flash: 0, nextId: 1
  };
  const p = W.player = { x: L.start.x, y: L.start.y, a: L.start.a, r: 0.25, vx: 0, vy: 0, hp: c.hp, armor: c.armor, armorClass: c.armorClass,
    ammo: Object.assign({}, c.ammo), backpack: c.backpack, owned: c.owned.slice(), weapon: c.weapon, pending: -1, switchT: 0, cool: 0, fireT: 9, refire: 0,
    keys: { red: false, blue: false, yellow: false }, bob: 0, bobPhase: 0, dmgFlash: 0, bonusFlash: 0, hurtA: null, hurtT: 9, grinT: 0, dead: false, useLatch: false, lastCell: -1, speed: 0 };
  void p;
  let enemyIdx = 0;
  const spawns = L.spawns.slice();
  if (diff.extras) for (const [x, y, ch] of L.hard) if (ENEMY_CHARS[ch]) spawns.push({ kind: 'enemy', type: ENEMY_CHARS[ch], x, y, extra: true });
  for (const s of spawns) {
    const x = s.x + 0.5, y = s.y + 0.5;
    if (s.kind === 'enemy') {
      const e = ENEMY[s.type]; const n = enemyIdx++;
      if (diff.thin && !e.boss && n % 4 === 3) continue;
      W.actors.push({ id: W.nextId++, cls: 'enemy', type: s.type, def: e, x, y, r: e.r, a: rng() * Math.PI * 2, hp: e.hp, state: 'idle', stateT: 0, cool: 0,
        lookT: rng() * 0.3, solid: true, shootable: true, dead: false, countKill: true, anim: rng() * 2, fired: 0, vis: false, visT: 0, stuckT: 0, sideT: 0, sideA: 0, lastX: x, lastY: y });
      W.stats.totalKills++;
      if (e.boss) W.bossAlive = true;
    } else if (s.kind === 'item') {
      W.items.push({ id: W.nextId++, type: s.type, x, y, taken: false, counted: true });
      W.stats.totalItems++;
    } else {
      const solid = s.type !== 'none';
      W.actors.push({ id: W.nextId++, cls: s.type === 'barrel' ? 'barrel' : 'decor', type: s.type, x, y, r: s.type === 'barrel' ? 0.28 : 0.3, solid, shootable: s.type === 'barrel', hp: 20, dead: false, state: 'idle', stateT: 0, a: 0 });
      if (isBlockedDecor(s.type)) W.blocked[s.y * L.w + s.x] = 1;
    }
  }
  computeLight(W);
  return W;
}

function computeLight(W) {
  const L = W.L, N = L.w * L.h; const base = new Float32Array(N);
  for (let i = 0; i < N; i++) base[i] = L.ambient + (L.sky[i] ? 0.18 : 0);
  W.flickers = [];
  for (const li of L.lights) {
    const contrib = []; const R = 5;
    for (let y = Math.max(0, Math.floor(li.y - R)); y <= Math.min(L.h - 1, Math.floor(li.y + R)); y++)
      for (let x = Math.max(0, Math.floor(li.x - R)); x <= Math.min(L.w - 1, Math.floor(li.x + R)); x++) {
        const d = Math.hypot(x + 0.5 - li.x, y + 0.5 - li.y); if (d > R) continue;
        const v = li.power * (1 - d / R) * (1 - d / R); const i = y * L.w + x;
        if (li.flicker) contrib.push(i, v); else base[i] += v;
      }
    if (li.flicker) W.flickers.push({ cells: contrib, phase: W.rng() * 10 });
  }
  W.baseLight = base; W.light.set(base);
}
function updateLight(W) {
  if (!W.flickers.length) return;
  W.light.set(W.baseLight);
  for (const f of W.flickers) {
    const t = W.time * 9 + f.phase; const m = 0.75 + 0.2 * Math.sin(t) + 0.12 * Math.sin(t * 2.7 + 1.3) + (Math.sin(t * 0.37) > 0.92 ? -0.4 : 0);
    for (let k = 0; k < f.cells.length; k += 2) W.light[f.cells[k]] += f.cells[k + 1] * m;
  }
}

/* ---------------- grid queries ---------------- */
function cellIdx(W, x, y) { return Math.floor(y) * W.L.w + Math.floor(x); }
function doorOf(W, i) { const d = W.L.doorAt[i]; return d >= 0 ? W.doors[d] : null; }
function cellBlocks(W, cx, cy) {
  const L = W.L; if (cx < 0 || cy < 0 || cx >= L.w || cy >= L.h) return true;
  const i = cy * L.w + cx, k = L.kind[i];
  if (k === K_WALL || k === K_EXIT) return true;
  if (k === K_DOOR) return W.doors[L.doorAt[i]].open < 0.92;
  return false;
}
function canOccupy(W, x, y, r, self) {
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) if (cellBlocks(W, cx, cy)) return false;
  const check = (b) => {
    const dx = x - b.x, dy = y - b.y, rr = r + b.r, nd = dx * dx + dy * dy; if (nd >= rr * rr) return true;
    const ox = self.x - b.x, oy = self.y - b.y, od = ox * ox + oy * oy; return od < rr * rr && nd >= od; // allow separating
  };
  for (const a of W.actors) { if (a === self || !a.solid || a.dead) continue; if (Math.abs(a.x - x) > 1.5 || Math.abs(a.y - y) > 1.5) continue; if (!check(a)) return false; }
  if (self !== W.player && !W.player.dead && !check(W.player)) return false;
  return true;
}
function moveEntity(W, e, dx, dy) {
  const dist = Math.hypot(dx, dy); const steps = Math.max(1, Math.ceil(dist / 0.15)); let moved = false;
  const sx = dx / steps, sy = dy / steps;
  for (let s = 0; s < steps; s++) {
    if (sx && canOccupy(W, e.x + sx, e.y, e.r, e)) { e.x += sx; moved = true; }
    if (sy && canOccupy(W, e.x, e.y + sy, e.r, e)) { e.y += sy; moved = true; }
  }
  return moved;
}
function doorHitT(d, ox, oy, dx, dy, mx, my) {
  if (d.open >= 1) return -1;
  if (d.horiz) { if (dy === 0) return -1; const t = (my + 0.5 - oy) / dy; if (t < 0) return -1; const f = ox + dx * t - mx; if (f < 0 || f > 1 || f < d.open) return -1; return t; }
  if (dx === 0) return -1; const t = (mx + 0.5 - ox) / dx; if (t < 0) return -1; const f = oy + dy * t - my; if (f < 0 || f > 1 || f < d.open) return -1; return t;
}
/* DDA trace along a (normalized) direction; returns first blocking surface (walls, exits, door panels). */
function trace(W, ox, oy, dx, dy, maxD) {
  const L = W.L; let mx = Math.floor(ox), my = Math.floor(oy);
  const ddx = dx === 0 ? 1e30 : Math.abs(1 / dx), ddy = dy === 0 ? 1e30 : Math.abs(1 / dy);
  let stepX, stepY, sdx, sdy;
  if (dx < 0) { stepX = -1; sdx = (ox - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - ox) * ddx; }
  if (dy < 0) { stepY = -1; sdy = (oy - my) * ddy; } else { stepY = 1; sdy = (my + 1 - oy) * ddy; }
  const i0 = my * L.w + mx;
  if (L.kind[i0] === K_DOOR) { const t = doorHitT(W.doors[L.doorAt[i0]], ox, oy, dx, dy, mx, my); if (t >= 0 && t <= maxD && t <= Math.min(sdx, sdy)) return { hit: true, dist: t, cx: mx, cy: my, door: W.doors[L.doorAt[i0]] }; }
  let t = 0, side = 0;
  for (let n = 0; n < 512; n++) {
    if (sdx < sdy) { t = sdx; sdx += ddx; mx += stepX; side = 0; } else { t = sdy; sdy += ddy; my += stepY; side = 1; }
    if (t > maxD) return { hit: false, dist: maxD };
    if (mx < 0 || my < 0 || mx >= L.w || my >= L.h) return { hit: true, dist: t, cx: mx, cy: my, side };
    const i = my * L.w + mx, k = L.kind[i];
    if (k === K_WALL || k === K_EXIT) return { hit: true, dist: t, cx: mx, cy: my, side, kind: k };
    if (k === K_DOOR) { const d = W.doors[L.doorAt[i]]; const dt = doorHitT(d, ox, oy, dx, dy, mx, my); if (dt >= 0 && dt <= Math.min(sdx, sdy) && dt <= maxD) return { hit: true, dist: dt, cx: mx, cy: my, door: d }; }
  }
  return { hit: false, dist: maxD };
}
function canSee(W, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy); if (d < 1e-6) return true;
  return !trace(W, ax, ay, dx / d, dy / d, d).hit;
}

/* ---------------- events ---------------- */
function emit(W, type, data) { W.events.push(Object.assign({ type }, data || {})); }
function msg(W, text) { emit(W, 'msg', { text }); }
function part(W, type, x, y, z, life) { W.parts.push({ type, x, y, z: z == null ? 0.5 : z, t: 0, life: life || 0.4 }); if (W.parts.length > 160) W.parts.shift(); }

/* ---------------- pickups ---------------- */
function giveAmmo(p, kind, n) { const max = MAX_AMMO[kind] * (p.backpack ? 2 : 1); if (p.ammo[kind] >= max) return false; p.ammo[kind] = Math.min(max, p.ammo[kind] + n); return true; }
function applyPickup(p, type, diff, dropped) {
  const mul = (diff && diff.ammoMul) || 1, half = dropped ? 0.5 : 1;
  const am = (n) => Math.max(1, Math.round(n * mul * half));
  const weapon = (idx, kind, n, name) => { const had = p.owned[idx]; const got = giveAmmo(p, kind, am(n)); if (had && !got) return { taken: false }; if (!had) { p.owned[idx] = true; p.pending = idx; } return { taken: true, msg: had ? `Picked up ${kind}.` : `You got the ${name}!`, sound: 'weapon', grin: !had }; };
  switch (type) {
    case 'stim': if (p.hp >= 100) return { taken: false }; p.hp = Math.min(100, p.hp + 10); return { taken: true, msg: 'Picked up a stim pack.', sound: 'item' };
    case 'medkit': if (p.hp >= 100) return { taken: false }; p.hp = Math.min(100, p.hp + 25); return { taken: true, msg: 'Picked up a medkit.', sound: 'item' };
    case 'orb': if (p.hp >= 200) return { taken: false }; p.hp = Math.min(200, p.hp + 100); return { taken: true, msg: 'Life orb! +100 health.', sound: 'power', grin: true };
    case 'vest': if (p.armor >= 100) return { taken: false }; p.armor = 100; p.armorClass = 1; return { taken: true, msg: 'Picked up the combat vest.', sound: 'item' };
    case 'plate': if (p.armor >= 200) return { taken: false }; p.armor = 200; p.armorClass = 2; return { taken: true, msg: 'Picked up the heavy plate armor!', sound: 'power' };
    case 'clip': return giveAmmo(p, 'bullets', am(10)) ? { taken: true, msg: 'Picked up a clip.', sound: 'item' } : { taken: false };
    case 'ammobox': return giveAmmo(p, 'bullets', am(50)) ? { taken: true, msg: 'Picked up a box of bullets.', sound: 'item' } : { taken: false };
    case 'shells': return giveAmmo(p, 'shells', am(4)) ? { taken: true, msg: 'Picked up 4 shells.', sound: 'item' } : { taken: false };
    case 'shellbox': return giveAmmo(p, 'shells', am(20)) ? { taken: true, msg: 'Picked up a box of shells.', sound: 'item' } : { taken: false };
    case 'rocket': return giveAmmo(p, 'rockets', am(1)) ? { taken: true, msg: 'Picked up a rocket.', sound: 'item' } : { taken: false };
    case 'rocketbox': return giveAmmo(p, 'rockets', am(5)) ? { taken: true, msg: 'Picked up a crate of rockets.', sound: 'item' } : { taken: false };
    case 'shotgun': return weapon(2, 'shells', 8, 'Scattergun');
    case 'chaingun': return weapon(3, 'bullets', 20, 'Rotary Gun');
    case 'launcher': return weapon(4, 'rockets', 2, 'Rocket Launcher');
    case 'backpack': { const first = !p.backpack; p.backpack = true; giveAmmo(p, 'bullets', 10); giveAmmo(p, 'shells', 4); giveAmmo(p, 'rockets', 1); return { taken: true, msg: first ? 'Picked up a backpack — double ammo capacity!' : 'Picked up a backpack full of ammo.', sound: 'item' }; }
    case 'keyRed': case 'keyBlue': case 'keyYellow': { const k = KEY_OF_ITEM[type]; p.keys[k] = true; return { taken: true, msg: `Picked up the ${k.toUpperCase()} keycard.`, sound: 'key' }; }
  }
  return { taken: false };
}

/* ---------------- damage ---------------- */
function damagePlayer(W, amount, srcX, srcY) {
  const p = W.player; if (p.dead || W.done) return 0;
  if (W.cheats.god) return 0;
  amount = Math.max(1, Math.round(amount * W.diff.dmgTaken));
  let saved = 0;
  if (p.armorClass > 0 && p.armor > 0) { saved = Math.floor(p.armorClass === 1 ? amount / 3 : amount / 2); if (saved > p.armor) saved = p.armor; p.armor -= saved; if (p.armor <= 0) { p.armor = 0; p.armorClass = 0; } }
  const taken = amount - saved; p.hp -= taken;
  p.dmgFlash = Math.min(1, p.dmgFlash + taken / 30 + 0.15); p.hurtT = 0;
  if (srcX != null) p.hurtA = angDiff(p.a, Math.atan2(srcY - p.y, srcX - p.x));
  if (p.hp <= 0) { p.hp = 0; p.dead = true; W.deadT = 0; emit(W, 'sound', { s: 'pdeath' }); msg(W, 'You died. Tap or press fire to try again.'); }
  else emit(W, 'sound', { s: 'pain', vol: 0.8 });
  return taken;
}
function damageActor(W, a, amount, fromPlayer) {
  if (a.dead || !a.shootable) return;
  a.hp -= amount;
  if (a.cls === 'barrel') { if (a.hp <= 0 && !a.exploding) { a.exploding = true; a.boomT = 0.15; } return; }
  if (a.hp <= 0) { killActor(W, a); return; }
  if (a.state === 'idle' || a.state === 'chase' || a.state === 'attack') {
    if (a.state === 'idle') wake(W, a, true);
    if (W.rng() < a.def.pain) { a.state = 'pain'; a.stateT = 0; emit(W, 'sound', { s: 'epain', x: a.x, y: a.y, mt: a.type }); }
  }
  void fromPlayer;
}
function killActor(W, a) {
  a.dead = true; a.solid = false; a.state = 'dying'; a.stateT = 0; a.shootable = false;
  if (a.countKill) W.stats.kills++;
  emit(W, 'sound', { s: 'edeath', x: a.x, y: a.y, mt: a.type });
  if (a.def && a.def.drop) W.items.push({ id: W.nextId++, type: a.def.drop, x: a.x, y: a.y, taken: false, counted: false, dropped: true });
  if (a.def && a.def.boss) { W.bossAlive = false; msg(W, 'The Warlord falls! The exit is unsealed.'); emit(W, 'sound', { s: 'secret' }); }
}
function explode(W, x, y, maxDmg, radius, owner) {
  part(W, 'boom', x, y, 0.45, 0.5); emit(W, 'sound', { s: 'boom', x, y });
  W.flash = Math.max(W.flash, 0.5);
  const p = W.player;
  const hitIt = (t, isP) => {
    const d = Math.max(0, Math.hypot(t.x - x, t.y - y) - t.r);
    if (d >= radius || !canSee(W, x, y, t.x, t.y)) return;
    const dmg = Math.round(maxDmg * (1 - d / radius));
    if (dmg <= 0) return;
    if (isP) damagePlayer(W, dmg, x, y); else damageActor(W, t, dmg, owner === p);
  };
  if (!p.dead) hitIt(p, true);
  for (const a of W.actors.slice()) if (!a.dead && a.shootable && !(a.def && a.def.noSplash)) hitIt(a, false);
}

/* ---------------- doors / use ---------------- */
function openDoor(W, d, byPlayer) {
  if (d.key && byPlayer && !W.player.keys[d.key] && !W.cheats.keys) { msg(W, `You need the ${d.key.toUpperCase()} keycard.`); emit(W, 'sound', { s: 'noway' }); return 'locked'; }
  if (d.key && !byPlayer && d.open < 0.92) return 'locked';
  if (d.secret && !byPlayer) return 'locked';
  if (d.state === 0 || d.state === 3) { d.state = 1; emit(W, 'sound', { s: 'door', x: d.x + 0.5, y: d.y + 0.5 }); }
  else if (d.state === 2) d.wait = Math.max(d.wait, 3);
  return 'ok';
}
function cellOccupied(W, d) {
  const inCell = (e) => e.x + e.r > d.x && e.x - e.r < d.x + 1 && e.y + e.r > d.y && e.y - e.r < d.y + 1;
  if (!W.player.dead && inCell(W.player)) return true;
  for (const a of W.actors) if (a.solid && !a.dead && inCell(a)) return true;
  return false;
}
function updateDoors(W, dt) {
  for (const d of W.doors) {
    if (d.state === 1) { d.open += dt * 2.2; if (d.open >= 1) { d.open = 1; d.state = 2; d.wait = d.secret ? Infinity : 4.5; } }
    else if (d.state === 2) { d.wait -= dt; if (d.wait <= 0) { if (cellOccupied(W, d)) d.wait = 0.8; else { d.state = 3; emit(W, 'sound', { s: 'doorclose', x: d.x + 0.5, y: d.y + 0.5 }); } } }
    else if (d.state === 3) { if (cellOccupied(W, d)) { d.state = 1; continue; } d.open -= dt * 2.2; if (d.open <= 0) { d.open = 0; d.state = 0; } }
  }
}
function playerUse(W) {
  const p = W.player, L = W.L; const dx = Math.cos(p.a), dy = Math.sin(p.a); const own = cellIdx(W, p.x, p.y);
  for (let t = 0.2; t <= 1.6; t += 0.05) {
    const cx = Math.floor(p.x + dx * t), cy = Math.floor(p.y + dy * t); const i = cy * L.w + cx;
    if (i === own) continue; const k = L.kind[i];
    if (k === K_EMPTY) continue;
    if (k === K_DOOR) { const d = W.doors[L.doorAt[i]]; if (d.open >= 0.92 && d.state === 2) continue; return openDoor(W, d, true); }
    if (k === K_EXIT) {
      if (L.bossExit && W.bossAlive) { msg(W, 'Sealed! Defeat the Warlord first.'); emit(W, 'sound', { s: 'noway' }); return 'sealed'; }
      if (!W.exitOn[i]) { W.exitOn[i] = 1; W.exitT = 0.7; emit(W, 'sound', { s: 'switch' }); msg(W, 'Exit activated!'); }
      return 'exit';
    }
    emit(W, 'sound', { s: 'noway' }); return 'wall';
  }
  return 'none';
}

/* ---------------- player weapons ---------------- */
function hasAmmoFor(p, idx, cheats) { const w = WEAPONS[idx]; return !w.ammo || (cheats && cheats.ammo) || p.ammo[w.ammo] >= 1; }
function selectWeapon(W, idx) {
  const p = W.player; if (idx < 0 || idx >= WEAPONS.length || !p.owned[idx]) return false;
  if (!hasAmmoFor(p, idx, W.cheats)) { msg(W, `No ammo for the ${WEAPONS[idx].name}.`); return false; }
  if (idx === p.weapon && p.pending < 0) return false;
  p.pending = idx; return true;
}
function cycleWeapon(W, dir) {
  const p = W.player; let i = p.pending >= 0 ? p.pending : p.weapon;
  for (let n = 0; n < WEAPONS.length; n++) { i = (i + dir + WEAPONS.length) % WEAPONS.length; if (p.owned[i] && hasAmmoFor(p, i, W.cheats)) { if (i !== p.weapon) p.pending = i; else p.pending = -1; return i; } }
  return p.weapon;
}
function bestWeapon(p, cheats) { for (const i of [3, 2, 1]) if (p.owned[i] && hasAmmoFor(p, i, cheats)) return i; return 0; }
function alertNoise(W) {
  const L = W.L, N = L.w * L.h, dist = new Int16Array(N).fill(-1), q = new Int32Array(N); const s = cellIdx(W, W.player.x, W.player.y);
  let h = 0, t = 0; dist[s] = 0; q[t++] = s;
  while (h < t) { const c = q[h++]; if (dist[c] >= 18) continue; const cx = c % L.w, cy = (c / L.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue; const n = ny * L.w + nx; if (dist[n] >= 0) continue;
      const k = L.kind[n]; if (k === K_WALL || k === K_EXIT) continue; if (k === K_DOOR && W.doors[L.doorAt[n]].open < 0.5) continue; dist[n] = dist[c] + 1; q[t++] = n; } }
  for (const a of W.actors) if (a.cls === 'enemy' && !a.dead && a.state === 'idle' && dist[cellIdx(W, a.x, a.y)] >= 0) wake(W, a, false);
}
function playerHitscan(W, ang, range, dmgR) {
  const p = W.player, dx = Math.cos(ang), dy = Math.sin(ang);
  const wall = trace(W, p.x, p.y, dx, dy, range); let best = null, bestT = wall.dist;
  for (const a of W.actors) {
    if (a.dead || !a.shootable) continue; const vx = a.x - p.x, vy = a.y - p.y; const t = vx * dx + vy * dy;
    if (t <= 0 || t >= bestT) continue; const perp = Math.abs(vx * dy - vy * dx); if (perp < a.r + 0.06) { best = a; bestT = t; }
  }
  if (best) { damageActor(W, best, randRange(W.rng, dmgR), true); part(W, best.cls === 'enemy' ? 'blood' : 'puff', p.x + dx * (bestT - 0.15), p.y + dy * (bestT - 0.15), 0.5, 0.35); return best; }
  if (wall.hit && wall.dist < range) part(W, 'puff', p.x + dx * (wall.dist - 0.05), p.y + dy * (wall.dist - 0.05), 0.45 + (W.rng() - 0.5) * 0.2, 0.35);
  return null;
}
/* light auto-aim: nudge toward a visible enemy close to the crosshair (classic games had vertical auto-aim; we have no vertical aim) */
function aimAngle(W) {
  const p = W.player; let bestA = p.a, bestD = 0.06;
  if (!W.autoAim) return p.a;
  for (const a of W.actors) {
    if (a.dead || a.cls !== 'enemy') continue; const ang = Math.atan2(a.y - p.y, a.x - p.x); const d = Math.abs(angDiff(p.a, ang)); const dist = Math.hypot(a.x - p.x, a.y - p.y);
    const lim = Math.min(0.1, Math.atan2(a.r * 1.6, dist)); if (d < lim && d < bestD + 0.04 && canSee(W, p.x, p.y, a.x, a.y)) { bestD = d; bestA = ang; }
  }
  return bestA;
}
function playerFire(W) {
  const p = W.player, w = WEAPONS[p.weapon];
  if (w.ammo && !W.cheats.ammo) { if (p.ammo[w.ammo] < 1) { const b = bestWeapon(p, W.cheats); if (b !== p.weapon) p.pending = b; return false; } p.ammo[w.ammo]--; }
  p.cool = w.rate; p.fireT = 0;
  const ang0 = aimAngle(W);
  if (w.kind === 'melee') { const hit = playerHitscan(W, ang0, w.range, w.dmg); emit(W, 'sound', { s: hit ? 'punch' : 'swing' }); return true; }
  emit(W, 'sound', { s: w.id }); W.flash = Math.max(W.flash, 0.35); p.muzzle = 0.07;
  if (w.kind === 'hitscan') {
    for (let k = 0; k < w.pellets; k++) {
      const spread = (w.pellets === 1 && p.refire === 0) ? 0 : w.spread;
      playerHitscan(W, ang0 + (W.rng() - 0.5) * 2 * spread, 40, w.dmg);
    }
  } else spawnProj(W, p, w.proj, p.x + Math.cos(ang0) * 0.35, p.y + Math.sin(ang0) * 0.35, ang0);
  alertNoise(W);
  return true;
}

/* ---------------- projectiles ---------------- */
function spawnProj(W, owner, type, x, y, ang) {
  const d = PROJ[type]; const mul = owner === W.player ? 1 : W.diff.projMul;
  W.projs.push({ type, x, y, dx: Math.cos(ang), dy: Math.sin(ang), speed: d.speed * mul, r: d.r, owner, life: 8, dead: false });
  if (owner !== W.player) emit(W, 'sound', { s: type === 'fireball' ? 'fireball' : 'launcher', x, y });
}
function projHit(W, pr, target) {
  const d = PROJ[pr.type]; pr.dead = true;
  if (target) { if (target === W.player) damagePlayer(W, randRange(W.rng, d.dmg), pr.owner.x, pr.owner.y); else damageActor(W, target, randRange(W.rng, d.dmg), pr.owner === W.player); }
  if (d.splash) explode(W, pr.x - pr.dx * 0.1, pr.y - pr.dy * 0.1, d.splashDmg, d.splash, pr.owner);
  else { part(W, 'fbhit', pr.x - pr.dx * 0.1, pr.y - pr.dy * 0.1, 0.5, 0.35); emit(W, 'sound', { s: 'fbhit', x: pr.x, y: pr.y }); }
}
function updateProjs(W, dt) {
  const p = W.player;
  for (const pr of W.projs) {
    if (pr.dead) continue; pr.life -= dt; if (pr.life <= 0) { pr.dead = true; continue; }
    const dist = pr.speed * dt, steps = Math.max(1, Math.ceil(dist / 0.1)), st = dist / steps;
    for (let s = 0; s < steps && !pr.dead; s++) {
      pr.x += pr.dx * st; pr.y += pr.dy * st;
      if (cellBlocks(W, Math.floor(pr.x), Math.floor(pr.y))) { projHit(W, pr, null); break; }
      if (pr.owner !== p && !p.dead && Math.hypot(p.x - pr.x, p.y - pr.y) < p.r + pr.r) { projHit(W, pr, p); break; }
      for (const a of W.actors) { if (a === pr.owner || a.dead || !a.solid) continue; if (Math.hypot(a.x - pr.x, a.y - pr.y) < a.r + pr.r) { projHit(W, pr, a.shootable ? a : null); break; } }
    }
    if (pr.type !== 'fireball' && !pr.dead && W.rng() < 0.6) part(W, 'smoke', pr.x - pr.dx * 0.25, pr.y - pr.dy * 0.25, 0.5, 0.5);
  }
  W.projs = W.projs.filter(q => !q.dead);
}

/* ---------------- monsters ---------------- */
function wake(W, a, silent) {
  if (a.state !== 'idle') return; a.state = 'chase'; a.stateT = 0; a.cool = 0.3 + W.rng() * 0.7;
  if (!silent || true) emit(W, 'sound', { s: 'sight', x: a.x, y: a.y, mt: a.type });
}
function sees(W, a) {
  const p = W.player; if (p.dead) return false; const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
  if (d > 30) return false;
  if (d > 2.2 && Math.abs(angDiff(a.a, Math.atan2(dy, dx))) > 1.75) return false;
  return canSee(W, a.x, a.y, p.x, p.y);
}
function updateFlow(W, dt) {
  const L = W.L, p = W.player, pc = cellIdx(W, p.x, p.y); W.flowT -= dt;
  if (pc === W.flowCell && W.flowT > 0) return; W.flowCell = pc; W.flowT = 0.5;
  const N = L.w * L.h, f = W.flow; f.fill(-1); const q = new Int32Array(N); let h = 0, t = 0; f[pc] = 0; q[t++] = pc;
  while (h < t) { const c = q[h++]; const cx = c % L.w, cy = (c / L.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue; const n = ny * L.w + nx; if (f[n] >= 0 || W.blocked[n]) continue;
      const k = L.kind[n]; if (k === K_WALL || k === K_EXIT) continue;
      if (k === K_DOOR) { const d = W.doors[L.doorAt[n]]; if ((d.key || d.secret) && d.open < 0.92) continue; }
      f[n] = f[c] + 1; q[t++] = n; } }
}
function startAttack(W, a, melee) { a.state = 'attack'; a.stateT = 0; a.fired = 0; a.melee = melee; a.a = Math.atan2(W.player.y - a.y, W.player.x - a.x); }
function enemyFire(W, a) {
  const p = W.player, e = a.def; const base = Math.atan2(p.y - a.y, p.x - a.x); const dist = Math.hypot(p.x - a.x, p.y - a.y);
  if (a.melee) { if (dist < a.r + p.r + 0.75) { damagePlayer(W, randRange(W.rng, e.melee), a.x, a.y); emit(W, 'sound', { s: 'claw', x: a.x, y: a.y }); } return; }
  if (e.kind === 'hitscan') {
    emit(W, 'sound', { s: e.pellets > 1 ? 'eshotgun' : 'epistol', x: a.x, y: a.y }); a.muzzle = 0.12;
    for (let k = 0; k < e.pellets; k++) {
      const ang = base + (W.rng() - 0.5) * 2 * e.spread; const dx = Math.cos(ang), dy = Math.sin(ang);
      const wall = trace(W, a.x, a.y, dx, dy, 40); const vx = p.x - a.x, vy = p.y - a.y; const t = vx * dx + vy * dy;
      if (t > 0 && t < wall.dist && Math.abs(vx * dy - vy * dx) < p.r + 0.05) damagePlayer(W, randRange(W.rng, e.dmg), a.x, a.y);
      else if (wall.hit) part(W, 'puff', a.x + dx * (wall.dist - 0.05), a.y + dy * (wall.dist - 0.05), 0.5, 0.3);
    }
  } else if (e.kind === 'proj') {
    const lead = e.boss ? (W.rng() - 0.5) * 0.12 : 0;
    spawnProj(W, a, e.proj, a.x + Math.cos(base) * (a.r + 0.2), a.y + Math.sin(base) * (a.r + 0.2), base + lead);
  }
}
function updateEnemy(W, a, dt) {
  const p = W.player, e = a.def; a.stateT += dt; if (a.muzzle) a.muzzle = Math.max(0, a.muzzle - dt);
  switch (a.state) {
    case 'idle': a.lookT -= dt; if (a.lookT <= 0) { a.lookT = 0.2 + W.rng() * 0.15; if (sees(W, a)) wake(W, a, false); } break;
    case 'pain': if (a.stateT > 0.28) { a.state = 'chase'; a.stateT = 0; } break;
    case 'dying': if (a.stateT > 0.7) { a.state = 'dead'; } break;
    case 'dead': break;
    case 'attack': {
      if (p.dead) { a.state = 'chase'; break; }
      const shots = e.burst ? (W.diff.thin ? 2 : e.burst) : 1, wind = e.boss ? 0.35 : (a.melee ? 0.3 : 0.42), gap = 0.3;
      a.a = Math.atan2(p.y - a.y, p.x - a.x);
      if (a.fired < shots && a.stateT >= wind + a.fired * gap) { a.fired++; if (a.melee || canSee(W, a.x, a.y, p.x, p.y)) enemyFire(W, a); }
      if (a.stateT >= wind + (shots - 1) * gap + 0.3) { a.state = 'chase'; a.stateT = 0; a.cool = (e.cd[0] + W.rng() * (e.cd[1] - e.cd[0])) * W.diff.cdMul; }
      break;
    }
    case 'chase': {
      if (p.dead) break;
      a.cool -= dt; a.visT -= dt;
      const dx = p.x - a.x, dy = p.y - a.y, d = Math.hypot(dx, dy);
      if (a.visT <= 0) { a.visT = 0.15; a.vis = canSee(W, a.x, a.y, p.x, p.y); }
      if (a.vis && a.cool <= 0) {
        if (e.melee && d < a.r + p.r + 0.6) { startAttack(W, a, true); break; }
        if (e.kind !== 'melee' && d < e.range && W.rng() < (d < 7 ? 0.85 : 0.45)) { startAttack(W, a, false); break; }
        a.cool = 0.25;
      }
      // movement
      let tx = p.x, ty = p.y;
      if (a.sideT > 0) { a.sideT -= dt; tx = a.x + Math.cos(a.sideA); ty = a.y + Math.sin(a.sideA); }
      else if (!(a.vis && d < 4.5)) {
        const L = W.L, c = cellIdx(W, a.x, a.y), cx = c % L.w, cy = (c / L.w) | 0; let best = W.flow[c], bx = -1, by = -1;
        for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + ox, ny = cy + oy; const n = ny * L.w + nx; const v = W.flow[n]; if (v >= 0 && (best < 0 || v < best)) { best = v; bx = nx; by = ny; } }
        if (bx >= 0) { tx = bx + 0.5; ty = by + 0.5; }
      }
      const mdx = tx - a.x, mdy = ty - a.y, md = Math.hypot(mdx, mdy);
      if (md > 0.05 && !(e.kind !== 'melee' && a.vis && d < 1.6)) {
        const sp = e.speed * W.diff.enemySpeed * dt; const ux = mdx / md, uy = mdy / md;
        // open doors ahead
        const ax = Math.floor(a.x + ux * 0.7), ay = Math.floor(a.y + uy * 0.7); const ai = ay * W.L.w + ax;
        if (W.L.kind[ai] === K_DOOR) { const dr = W.doors[W.L.doorAt[ai]]; if (dr.open < 0.92) openDoor(W, dr, false); }
        const ox = a.x, oy = a.y; moveEntity(W, a, ux * sp, uy * sp);
        if (a.sideT <= 0) a.a = Math.atan2(uy, ux);
        if (Math.hypot(a.x - ox, a.y - oy) < sp * 0.25) { a.stuckT += dt; if (a.stuckT > 0.45) { a.stuckT = 0; a.sideT = 0.5; a.sideA = Math.atan2(uy, ux) + (W.rng() < 0.5 ? 1 : -1) * (1.2 + W.rng()); } }
        else a.stuckT = 0;
      } else a.a = Math.atan2(dy, dx);
      a.anim += dt * e.speed * 1.6;
      break;
    }
  }
}
function updateActors(W, dt) {
  for (const a of W.actors) {
    if (a.cls === 'enemy') updateEnemy(W, a, dt);
    else if (a.cls === 'barrel' && a.exploding && !a.dead) { a.boomT -= dt; if (a.boomT <= 0) { a.dead = true; a.solid = false; a.shootable = false; a.state = 'dead'; explode(W, a.x, a.y, 128, 2.2, W.player); } }
  }
}

/* ---------------- main update ---------------- */
function blankInput() { return { fwd: 0, strafe: 0, turn: 0, turnAxis: 0, fire: false, use: false, slot: -1, cycle: 0 }; }
function update(W, input, dt) {
  dt = Math.min(dt, 0.05); input = input || blankInput();
  W.events.length = 0;
  if (W.done) return;
  W.time += dt; W.stats.time += dt;
  W.flash = Math.max(0, W.flash - dt * 3);
  updateLight(W);
  const p = W.player;
  if (p.dead) { W.deadT += dt; p.dmgFlash = Math.max(0.35, p.dmgFlash - dt); }
  else updatePlayer(W, input, dt);
  updateDoors(W, dt);
  updateFlow(W, dt);
  updateActors(W, dt);
  updateProjs(W, dt);
  for (const q of W.parts) q.t += dt; W.parts = W.parts.filter(q => q.t < q.life);
  if (W.exitT > 0) { W.exitT -= dt; if (W.exitT <= 0) { W.done = true; emit(W, 'levelDone'); } }
}
function updatePlayer(W, inp, dt) {
  const p = W.player, L = W.L;
  p.a += (inp.turn || 0) + (inp.turnAxis || 0) * 2.9 * dt;
  p.a = ((p.a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const cs = Math.cos(p.a), sn = Math.sin(p.a);
  let fx = (inp.fwd || 0), sx = (inp.strafe || 0); const m = Math.hypot(fx, sx); if (m > 1) { fx /= m; sx /= m; }
  const SPEED = 6.0; const tvx = (cs * fx - sn * sx) * SPEED, tvy = (sn * fx + cs * sx) * SPEED;
  const k = Math.min(1, dt * 11); p.vx += (tvx - p.vx) * k; p.vy += (tvy - p.vy) * k;
  if (Math.abs(p.vx) < 1e-3) p.vx = 0; if (Math.abs(p.vy) < 1e-3) p.vy = 0;
  const ox = p.x, oy = p.y; moveEntity(W, p, p.vx * dt, p.vy * dt);
  const moved = Math.hypot(p.x - ox, p.y - oy) / Math.max(dt, 1e-4); p.speed = moved;
  p.bobPhase += moved * dt * 1.9; p.bob = Math.min(1, moved / SPEED);
  p.dmgFlash = Math.max(0, p.dmgFlash - dt * 1.6); p.bonusFlash = Math.max(0, p.bonusFlash - dt * 2.5); p.hurtT += dt; p.grinT = Math.max(0, p.grinT - dt);
  if (p.muzzle) p.muzzle = Math.max(0, p.muzzle - dt);
  // seen cells (automap) — mark neighbourhood
  const pc = cellIdx(W, p.x, p.y);
  // secrets
  const d = doorOf(W, pc);
  if (d && d.secret && !d.found) { d.found = true; W.stats.secrets++; msg(W, 'A secret is revealed!'); emit(W, 'sound', { s: 'secret' }); }
  // weapons
  if (inp.slot >= 0) selectWeapon(W, inp.slot);
  if (inp.cycle) cycleWeapon(W, inp.cycle);
  if (p.pending >= 0 && p.switchT <= 0) { p.switchT = 0.36; p.switchTo = p.pending; p.pending = -1; emit(W, 'sound', { s: 'wswitch' }); }
  if (p.switchT > 0) { const before = p.switchT; p.switchT -= dt; if (before > 0.18 && p.switchT <= 0.18) p.weapon = p.switchTo; if (p.switchT < 0) p.switchT = 0; }
  p.cool -= dt; p.fireT += dt;
  if (inp.fire && p.cool <= 0 && p.switchT <= 0) { if (playerFire(W)) p.refire++; }
  if (!inp.fire) p.refire = 0;
  // use
  if (inp.use && !p.useLatch) playerUse(W);
  p.useLatch = !!inp.use;
  // pickups
  for (const it of W.items) {
    if (it.taken) continue; if (Math.abs(it.x - p.x) > 0.7 || Math.abs(it.y - p.y) > 0.7) continue;
    if (Math.hypot(it.x - p.x, it.y - p.y) > 0.62) continue;
    const r = applyPickup(p, it.type, W.diff, it.dropped);
    if (r.taken) { it.taken = true; if (it.counted) W.stats.items++; p.bonusFlash = 0.5; if (r.grin) p.grinT = 1.2; msg(W, r.msg); emit(W, 'sound', { s: r.sound }); }
  }
  void L;
}

/* ---------------- stats ---------------- */
function levelResult(W) {
  const s = W.stats; const pct = (a, b) => b ? Math.round(100 * a / b) : 100;
  return { level: W.levelIndex, name: W.L.name, kills: pct(s.kills, s.totalKills), items: pct(s.items, s.totalItems), secrets: pct(s.secrets, s.totalSecrets), time: Math.round(s.time * 10) / 10, par: W.L.par,
    rawKills: s.kills, totalKills: s.totalKills, rawItems: s.items, totalItems: s.totalItems, rawSecrets: s.secrets, totalSecrets: s.totalSecrets };
}
function carryFromPlayer(p) { return sanitizeCarry({ hp: Math.max(1, p.hp), armor: p.armor, armorClass: p.armorClass, ammo: Object.assign({}, p.ammo), owned: p.owned.slice(), weapon: p.weapon, backpack: p.backpack }); }
function recordLevelDone(save, W) {
  const r = levelResult(W); const s = save; const i = W.levelIndex;
  const prev = s.best[i]; if (!prev || r.time < prev.time) s.best[i] = { time: r.time, kills: r.kills, items: r.items, secrets: r.secrets };
  else s.best[i] = { time: prev.time, kills: Math.max(prev.kills, r.kills), items: Math.max(prev.items, r.items), secrets: Math.max(prev.secrets, r.secrets) };
  if (i + 1 < LEVELS.length) { s.unlocked = Math.max(s.unlocked, i + 1); s.cur = { level: i + 1, diff: W.diffIndex, carry: carryFromPlayer(W.player) }; }
  else s.cur = null;
  s.diff = W.diffIndex;
  return r;
}

/* ---------------- autopilot (tests + demo) ---------------- */
function findPath(W, from, isGoal, keys) {
  const L = W.L, N = L.w * L.h, prev = new Int32Array(N).fill(-2), q = new Int32Array(N); let h = 0, t = 0; prev[from] = -1; q[t++] = from;
  while (h < t) {
    const c = q[h++]; if (isGoal(c)) { const path = []; for (let x = c; x !== -1; x = prev[x]) path.push(x); return path.reverse(); }
    const cx = c % L.w, cy = (c / L.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue; const n = ny * L.w + nx; if (prev[n] !== -2 || W.blocked[n]) continue;
      const k = L.kind[n]; if (k === K_WALL || k === K_EXIT) continue;
      if (k === K_DOOR) { const d = W.doors[L.doorAt[n]]; if (d.secret && d.open < 0.92) continue; if (d.key && !keys[d.key]) continue; }
      prev[n] = c; q[t++] = n; }
  }
  return null;
}
function autopilot(W, ap, dt) {
  const inp = blankInput(); const p = W.player, L = W.L;
  if (p.dead || W.done || W.exitT > 0) return inp;
  ap.t = (ap.t || 0) + dt; ap.pathT = (ap.pathT || 0) - dt;
  const face = (tx, ty) => { const d = angDiff(p.a, Math.atan2(ty - p.y, tx - p.x)); inp.turn = clamp(d, -7 * dt, 7 * dt); return Math.abs(d); };
  // pick a weapon
  const boss = W.actors.find(a => a.def && a.def.boss && !a.dead && Math.hypot(a.x - p.x, a.y - p.y) > 3.5 && Math.hypot(a.x - p.x, a.y - p.y) < 14);
  const bw = (boss && p.owned[4] && hasAmmoFor(p, 4, W.cheats)) ? 4 : bestWeapon(p, W.cheats);
  if (p.weapon !== bw && p.pending < 0 && p.switchT <= 0) inp.slot = bw;
  // targets
  ap.ignore = ap.ignore || {};
  let target = null, td = 1e9;
  for (const a of W.actors) {
    if (a.dead || !a.shootable || ap.ignore[a.id]) continue;
    const d = Math.hypot(a.x - p.x, a.y - p.y);
    if (a.cls === 'barrel' && d > 2.5) continue;
    if (d < 14 && d < td && canSee(W, p.x, p.y, a.x, a.y)) { target = a; td = d; }
  }
  if (target) {
    if (ap.tgt !== target.id) { ap.tgt = target.id; ap.tgtT = 0; } ap.tgtT += dt; if (ap.tgtT > 10) { ap.ignore[target.id] = 1; }
    if (target.cls === 'barrel' && td < 2.4) { inp.fwd = -1; }
    const err = face(target.x, target.y); if (err < 0.07) inp.fire = true;
    if (target.cls === 'enemy' && target.def.kind === 'proj') inp.strafe = (Math.floor(ap.t / 0.9) % 2) ? 1 : -1;
    return inp;
  }
  ap.tgt = null;
  const here = cellIdx(W, p.x, p.y);
  if (ap.pathT <= 0 || ap.from !== here || !ap.path) {
    ap.pathT = 0.4; ap.from = here;
    const keyGoal = c => W.items.some(it => !it.taken && KEY_OF_ITEM[it.type] && !p.keys[KEY_OF_ITEM[it.type]] && cellIdx(W, it.x, it.y) === c);
    let path = null;
    if (p.hp < 60 || p.armor < 20) {
      const want = it => !it.taken && ((p.hp < 60 && (it.type === 'stim' || it.type === 'medkit' || it.type === 'orb')) || (p.armor < 20 && (it.type === 'vest' || it.type === 'plate')));
      const hp = findPath(W, here, c => W.items.some(it => want(it) && cellIdx(W, it.x, it.y) === c), p.keys);
      if (hp && hp.length <= 14) { path = hp; ap.goal = 'heal'; }
    }
    if (!path) { path = findPath(W, here, keyGoal, p.keys); ap.goal = 'key'; }
    if (!path) {
      ap.goal = 'exit';
      const exitAdj = c => L.kind[c] === K_EMPTY && L.exits.some(e => Math.abs((e % L.w) - (c % L.w)) + Math.abs(((e / L.w) | 0) - ((c / L.w) | 0)) === 1);
      path = findPath(W, here, exitAdj, p.keys);
      if (path && W.L.bossExit && W.bossAlive) { const boss = W.actors.find(a => a.def && a.def.boss && !a.dead); if (boss) { const bc = cellIdx(W, boss.x, boss.y); const bp = findPath(W, here, c => c === bc || Math.abs((c % L.w) - (bc % L.w)) + Math.abs(((c / L.w) | 0) - ((bc / L.w) | 0)) <= 1, p.keys); if (bp) { path = bp; ap.goal = 'boss'; } } }
    }
    ap.path = path;
  }
  const path = ap.path; if (!path) { inp.turnAxis = 1; return inp; }
  if (path.length === 1 && ap.goal === 'exit') {
    const ex = L.exits.find(e => Math.abs((e % L.w) - (here % L.w)) + Math.abs(((e / L.w) | 0) - ((here / L.w) | 0)) === 1);
    const exx = (ex % L.w) + 0.5, exy = ((ex / L.w) | 0) + 0.5; const err = face(exx, exy);
    const cxp = (here % L.w) + 0.5, cyp = ((here / L.w) | 0) + 0.5; if (Math.hypot(p.x - cxp, p.y - cyp) > 0.25) { const dd = angDiff(p.a, Math.atan2(cyp - p.y, cxp - p.x)); inp.fwd = Math.cos(dd) * 0.5; inp.strafe = Math.sin(dd) * 0.5; }
    if (err < 0.15) inp.use = (Math.floor(ap.t * 8) % 2) === 0; return inp;
  }
  const next = path[Math.min(1, path.length - 1)]; const nx = (next % L.w) + 0.5, ny = ((next / L.w) | 0) + 0.5;
  if (L.kind[next] === K_DOOR) { const d = W.doors[L.doorAt[next]]; if (d.open < 0.92) { const err = face(nx, ny); if (err < 0.3) inp.use = (Math.floor(ap.t * 8) % 2) === 0; if (d.state === 1) inp.fwd = 0; return inp; } }
  // look ahead for smoother motion
  let tx = nx, ty = ny;
  if (path.length > 2) { const n2 = path[2]; const x2 = (n2 % L.w) + 0.5, y2 = ((n2 / L.w) | 0) + 0.5; if (L.kind[n2] === K_EMPTY && canSee(W, p.x, p.y, x2, y2) && Math.hypot(p.x - nx, p.y - ny) < 0.6) { tx = x2; ty = y2; } }
  const err = face(tx, ty);
  const dd = angDiff(p.a, Math.atan2(ty - p.y, tx - p.x));
  inp.fwd = Math.cos(dd); inp.strafe = Math.sin(dd) * 0.8; if (err > 1.2) inp.fwd *= 0.3;
  // stuck handling
  ap.lastX = ap.lastX == null ? p.x : ap.lastX; ap.lastY = ap.lastY == null ? p.y : ap.lastY; ap.chk = (ap.chk || 0) + dt;
  if (ap.chk > 0.8) { if (Math.hypot(p.x - ap.lastX, p.y - ap.lastY) < 0.08) ap.unstick = 0.35; ap.chk = 0; ap.lastX = p.x; ap.lastY = p.y; }
  if (ap.unstick > 0) { ap.unstick -= dt; inp.strafe = (Math.floor(ap.t) % 2) ? 1 : -1; inp.fwd = -0.3; }
  return inp;
}

const BO = { VERSION, SAVE_KEY, TEX, TID, LEVELS, ENEMY, PROJ, WEAPONS, DIFFS, MAX_AMMO, K_EMPTY, K_WALL, K_DOOR, K_EXIT,
  makeRng, clamp, angDiff, parseLevel, validateLevel, solveLevel, reachable, defaultCarry, kitForLevel, sanitizeCarry,
  defaultSave, sanitizeSave, loadSave, writeSave, createWorld, cellBlocks, canOccupy, moveEntity, trace, canSee, doorHitT,
  applyPickup, giveAmmo, damagePlayer, damageActor, explode, openDoor, playerUse, selectWeapon, cycleWeapon, bestWeapon,
  playerFire, spawnProj, updateEnemy, wake, sees, update, blankInput, levelResult, carryFromPlayer, recordLevelDone,
  findPath, autopilot, cellIdx, alertNoise, aimAngle, updateDoors };
root.BO = BO;
if (typeof module !== 'undefined' && module.exports) module.exports = BO;
})(typeof window !== 'undefined' ? window : globalThis);
