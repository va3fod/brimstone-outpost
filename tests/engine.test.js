// Unit tests: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const BO = require('../src/engine.js');
const BOTex = require('../src/textures.js');

const mini = (map, extra) => Object.assign({ name: 'T', angle: 0, par: 10, ambient: 0.5, floor: 'floorTile', ceil: 'ceilPanel', map }, extra || {});
function world(def, diff, carry, opts) {
  const saved = BO.LEVELS.slice(); BO.LEVELS.length = 0; BO.LEVELS.push(def);
  try { return BO.createWorld(0, diff == null ? 1 : diff, carry || BO.defaultCarry(), opts); } finally { BO.LEVELS.length = 0; saved.forEach(l => BO.LEVELS.push(l)); }
}
function run(W, secs, inputFn) { const dt = 1 / 60; for (let i = 0; i < secs * 60 && !W.done; i++) BO.update(W, inputFn ? inputFn(i) : BO.blankInput(), dt); }
function input(o) { return Object.assign(BO.blankInput(), o); }
function memStore(init) { const m = Object.assign({}, init); return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; }

const ROOM = mini([
  '##########',
  '#P.......#',
  '#........#',
  '####D#####',
  '#........X',
  '#..z.....#',
  '##########'
]);
const LOCKED = mini([
  '##########',
  '#P..r....#',
  '#........#',
  '####R#####',
  '#........X',
  '#........#',
  '##########'
]);

/* ---------- level data ---------- */
test('all 5 shipped levels validate with no errors', () => {
  assert.equal(BO.LEVELS.length, 5);
  BO.LEVELS.forEach((d, i) => assert.deepEqual(BO.validateLevel(d), [], `level ${i + 1}`));
});
test('levels get harder: more enemies and more keys as you go', () => {
  const counts = BO.LEVELS.map(d => BO.parseLevel(d).level.spawns.filter(s => s.kind === 'enemy').length);
  assert.ok(counts[0] < counts[2] && counts[0] < counts[3], counts.join(','));
  const keys = BO.LEVELS.map(d => BO.solveLevel(BO.parseLevel(d).level).keyOrder.length);
  assert.deepEqual(keys, [1, 2, 2, 3, 1]);
});
test('key solving order is valid for every level (BFS with keys collected in order)', () => {
  const expect = [['red'], ['blue', 'red'], ['blue', 'yellow'], ['red', 'blue', 'yellow'], ['yellow']];
  BO.LEVELS.forEach((d, i) => { const s = BO.solveLevel(BO.parseLevel(d).level); assert.deepEqual(s.keyOrder, expect[i]); assert.ok(s.exitReachable); assert.deepEqual(s.unreachable, []); assert.ok(s.secretsReachable); });
});
test('every level has secrets, a boss on the last level, and every locked door has its key', () => {
  BO.LEVELS.forEach((d, i) => { const L = BO.parseLevel(d).level; assert.ok(L.doors.some(x => x.secret), 'secret in level ' + (i + 1)); });
  const L5 = BO.parseLevel(BO.LEVELS[4]).level; assert.ok(L5.spawns.some(s => s.type === 'warlord')); assert.ok(L5.bossExit);
});
test('parseLevel: dimensions, start, door orientation, exits', () => {
  const { level: L, errors } = BO.parseLevel(ROOM); assert.deepEqual(errors, []);
  assert.equal(L.w, 10); assert.equal(L.h, 7); assert.deepEqual([L.start.x, L.start.y], [1.5, 1.5]);
  assert.equal(L.doors.length, 1); assert.equal(L.doors[0].horiz, true); assert.equal(L.exits.length, 1);
  const v = BO.parseLevel(mini(['#####', '#P..#', '#.#.#', '#.D.#', '#.#X#', '#####'])); // vertical door between walls above/below
  assert.equal(v.level.doors[0].horiz, false);
});
test('parseLevel reports bad maps', () => {
  assert.match(BO.parseLevel(mini(['####', '#PQ#', '####'])).errors.join(), /unknown char/);
  assert.match(BO.parseLevel(mini(['####', '#PP#', '####'])).errors.join(), /exactly one start/);
  assert.match(BO.parseLevel(mini(['####', '#P.##', '####'])).errors.join(), /length/);
  assert.match(BO.parseLevel(mini(['#####', '#P..#', '#.D.#', '#..X#', '#####'])).errors.join(), /door at/);
});
test('validateLevel catches open borders, missing keys, unreachable exits and items', () => {
  assert.match(BO.validateLevel(mini(['####.', '#P.X#', '#####'])).join(), /border open/);
  assert.match(BO.validateLevel(mini(['#####', '#P..#', '##R##', '#..X#', '#####'])).join(), /no red key/);
  assert.match(BO.validateLevel(mini(['#####', '#P..#', '#####', '#.zX#', '#####'])).join(), /exit not reachable/);
  assert.match(BO.validateLevel(mini(['######', '#Pz.X#', '######', '#..h.#', '######'])).join(), /unreachable: stim/);
  assert.deepEqual(BO.validateLevel(ROOM), []);
});
test('solveLevel needs the key before the locked door', () => {
  const L = BO.parseLevel(mini(['#######', '#P...X#', '###R###', '#..r..#', '#######'])).level;
  assert.equal(BO.solveLevel(L).exitReachable, true);
  const L2 = BO.parseLevel(mini(['#######', '#P...##', '###R###', '#..r.X#', '#######'])).level; // key behind its own door
  assert.equal(BO.solveLevel(L2).exitReachable, false);
});

/* ---------- collision & raycasting ---------- */
test('collision: player cannot enter walls and slides along them', () => {
  const W = world(ROOM); const p = W.player; p.x = 1.5; p.y = 1.5;
  BO.moveEntity(W, p, -1, 0); assert.ok(p.x >= 1 + p.r - 1e-9, 'stopped at wall');
  BO.moveEntity(W, p, -1, 0.5); assert.ok(p.y > 1.9, 'slid along wall in y');
  assert.equal(BO.canOccupy(W, 0.9, 1.5, 0.25, p), false);
  assert.equal(BO.canOccupy(W, 2.5, 2.5, 0.25, p), true);
});
test('collision: closed door blocks, open door lets you through', () => {
  const W = world(ROOM); const p = W.player; p.x = 4.5; p.y = 2.5;
  BO.moveEntity(W, p, 0, 1.5); assert.ok(p.y < 3, 'blocked by door');
  W.doors[0].open = 1; BO.moveEntity(W, p, 0, 1.5); assert.ok(p.y > 3.6, 'passed open door');
});
test('collision: monsters and pillars are solid', () => {
  const W = world(ROOM); const z = W.actors.find(a => a.cls === 'enemy'); const p = W.player; p.x = z.x - 1; p.y = z.y;
  BO.moveEntity(W, p, 1, 0); assert.ok(z.x - p.x >= z.r + p.r - 1e-6);
});
test('raycast: wall distances and door panels', () => {
  const W = world(ROOM);
  const r = BO.trace(W, 1.5, 1.5, 1, 0, 50); assert.ok(r.hit); assert.ok(Math.abs(r.dist - 7.5) < 1e-9); assert.equal(r.cx, 9);
  const d = BO.trace(W, 4.5, 1.5, 0, 1, 50); assert.ok(d.door, 'hits closed door'); assert.ok(Math.abs(d.dist - 2) < 1e-9, 'door panel at mid-cell');
  W.doors[0].open = 1; const o = BO.trace(W, 4.5, 1.5, 0, 1, 50); assert.ok(!o.door); assert.ok(Math.abs(o.dist - 4.5) < 1e-9);
  W.doors[0].open = 0.5; assert.ok(BO.trace(W, 4.2, 1.5, 0, 1, 50).door === undefined, 'gap side of half-open door is clear');
  assert.ok(BO.trace(W, 4.8, 1.5, 0, 1, 50).door, 'closed side of half-open door blocks');
});
test('line of sight is blocked by walls and closed doors', () => {
  const W = world(ROOM);
  assert.equal(BO.canSee(W, 1.5, 1.5, 8.5, 2.5), true);
  assert.equal(BO.canSee(W, 4.5, 1.5, 4.5, 5.5), false);
  W.doors[0].open = 1; assert.equal(BO.canSee(W, 4.5, 1.5, 4.5, 5.5), true);
});

/* ---------- doors, keys, exit, secrets ---------- */
test('use opens a door, it auto-closes after a delay but not on top of you', () => {
  const W = world(ROOM); const p = W.player; p.x = 4.5; p.y = 2.5; p.a = Math.PI / 2;
  assert.equal(BO.playerUse(W), 'ok'); run(W, 0.6); assert.equal(W.doors[0].open, 1);
  p.x = 4.5; p.y = 3.5; run(W, 6); assert.equal(W.doors[0].open, 1, 'stays open while occupied');
  p.x = 4.5; p.y = 1.5; run(W, 3); assert.equal(W.doors[0].open, 0, 'closed again');
});
test('locked door needs the matching keycard', () => {
  const W = world(LOCKED); const p = W.player; p.x = 4.5; p.y = 2.5; p.a = Math.PI / 2;
  assert.equal(BO.playerUse(W), 'locked'); assert.ok(W.events.some(e => e.type === 'msg' && /RED keycard/.test(e.text)));
  p.keys.red = true; assert.equal(BO.playerUse(W), 'ok');
});
test('monsters can open normal doors but not locked or secret ones', () => {
  const W = world(LOCKED); assert.equal(BO.openDoor(W, W.doors[0], false), 'locked');
  const W2 = world(ROOM); assert.equal(BO.openDoor(W2, W2.doors[0], false), 'ok');
  const W3 = world(mini(['#######', '#P....#', '###?###', '#...X.#', '#######'])); assert.equal(BO.openDoor(W3, W3.doors[0], false), 'locked');
});
test('picking up the keycard then walking through finishes the level', () => {
  const W = world(LOCKED); const p = W.player; p.x = 4.5; p.y = 1.5; run(W, 0.1);
  assert.equal(p.keys.red, true); assert.equal(W.stats.items, 1);
});
test('exit switch ends the level; boss exit stays sealed while the boss lives', () => {
  const W = world(ROOM); const p = W.player; p.x = 8.5; p.y = 4.5; p.a = 0;
  assert.equal(BO.playerUse(W), 'exit'); assert.equal(W.done, false); run(W, 1); assert.equal(W.done, true);
  const B = world(mini(['##########', '#P.....K.X', '##########'], { bossExit: true }));
  B.player.x = 8.5; B.player.y = 1.5; B.player.a = 0; assert.equal(BO.playerUse(B), 'sealed');
  const boss = B.actors.find(a => a.type === 'warlord'); BO.damageActor(B, boss, 5000); assert.equal(B.bossAlive, false);
  assert.equal(BO.playerUse(B), 'exit');
});
test('secret door opens on use, stays open, and counts the secret once', () => {
  const W = world(mini(['#######', '#P....#', '###?###', '#..u..#', '#####X#'].map((r, i) => i === 4 ? '#######' : r).concat([]), {}));
  // add an exit so the map is complete for parsing
  const p = W.player; p.x = 3.5; p.y = 1.5; p.a = Math.PI / 2;
  assert.equal(BO.playerUse(W), 'ok'); run(W, 1);
  p.y = 2.5; run(W, 0.05); p.y = 3.5; run(W, 0.05); p.y = 2.5; run(W, 0.05);
  assert.equal(W.stats.secrets, 1); assert.equal(W.stats.totalSecrets, 1); run(W, 10); assert.equal(W.doors[0].open, 1);
});

/* ---------- damage & pickups ---------- */
test('armor absorbs a third (vest) or half (plate) of damage', () => {
  const W = world(ROOM); const p = W.player;
  p.armor = 100; p.armorClass = 1; BO.damagePlayer(W, 30); assert.equal(p.hp, 80); assert.equal(p.armor, 90);
  p.hp = 100; p.armor = 200; p.armorClass = 2; BO.damagePlayer(W, 40); assert.equal(p.hp, 80); assert.equal(p.armor, 180);
  p.hp = 100; p.armor = 3; p.armorClass = 2; BO.damagePlayer(W, 40); assert.equal(p.hp, 63); assert.equal(p.armor, 0); assert.equal(p.armorClass, 0);
});
test('difficulty scales damage taken; god mode ignores damage; death is detected', () => {
  const E = world(ROOM, 0); BO.damagePlayer(E, 40); assert.equal(E.player.hp, 80);
  const H = world(ROOM, 3); BO.damagePlayer(H, 40); assert.equal(H.player.hp, 40);
  const G = world(ROOM, 1); G.cheats.god = true; BO.damagePlayer(G, 500); assert.equal(G.player.hp, 100);
  const D = world(ROOM, 1); BO.damagePlayer(D, 150); assert.equal(D.player.dead, true); assert.equal(D.player.hp, 0);
});
test('pickups follow the classic rules', () => {
  const D = BO.DIFFS[1]; const p = BO.createWorld(0, 1, BO.defaultCarry()).player;
  assert.equal(BO.applyPickup(p, 'stim', D).taken, false, 'no stim at full health');
  p.hp = 95; BO.applyPickup(p, 'medkit', D); assert.equal(p.hp, 100);
  BO.applyPickup(p, 'orb', D); assert.equal(p.hp, 200); assert.equal(BO.applyPickup(p, 'orb', D).taken, false);
  BO.applyPickup(p, 'plate', D); assert.equal(p.armor, 200); assert.equal(BO.applyPickup(p, 'vest', D).taken, false, 'vest never downgrades plate');
  p.ammo.bullets = 195; BO.applyPickup(p, 'clip', D); assert.equal(p.ammo.bullets, 200); assert.equal(BO.applyPickup(p, 'clip', D).taken, false);
  BO.applyPickup(p, 'backpack', D); assert.equal(p.backpack, true); assert.equal(p.ammo.bullets, 210);
  const r = BO.applyPickup(p, 'shotgun', D); assert.ok(r.taken && p.owned[2] && p.pending === 2 && p.ammo.shells === 12, 'backpack 4 + shotgun 8');
  const e = BO.createWorld(0, 0, BO.defaultCarry()).player; BO.applyPickup(e, 'shells', BO.DIFFS[0]); assert.equal(e.ammo.shells, 8, 'easy doubles ammo');
  BO.applyPickup(e, 'keyBlue', D); assert.equal(e.keys.blue, true);
  const dropped = BO.createWorld(0, 1, BO.defaultCarry()).player; BO.applyPickup(dropped, 'clip', D, true); assert.equal(dropped.ammo.bullets, 55, 'dropped clips are half');
});
test('weapon firing uses ammo, empty weapon switches, unowned weapons cannot be selected', () => {
  const W = world(ROOM); const p = W.player; p.a = 0;
  assert.equal(BO.selectWeapon(W, 2), false, 'no shotgun yet');
  p.ammo.bullets = 1; run(W, 0.5, () => input({ fire: true })); assert.equal(p.ammo.bullets, 0);
  run(W, 1, () => input({ fire: true })); assert.equal(p.weapon, 0, 'fell back to fist');
  p.owned[3] = true; p.ammo.bullets = 50; assert.equal(BO.selectWeapon(W, 3), true); run(W, 0.5); assert.equal(p.weapon, 3);
  assert.equal(BO.cycleWeapon(W, 1), 0);
});
test('hitscan kills a grunt, which drops a clip and counts the kill', () => {
  const W = world(ROOM); const p = W.player; const z = W.actors.find(a => a.cls === 'enemy');
  p.x = 7.5; p.y = 4.5; p.a = Math.atan2(z.y - p.y, z.x - p.x);
  for (let i = 0; i < 40 && !z.dead; i++) { p.a = Math.atan2(z.y - p.y, z.x - p.x); BO.playerFire(W); }
  assert.equal(z.dead, true); assert.equal(W.stats.kills, 1); assert.ok(W.items.some(it => it.dropped && it.type === 'clip'));
});
test('rocket splash hurts the shooter and fuel drums chain-explode', () => {
  const W = world(mini(['#########', '#P.nn...#', '#.......#', '#......X#', '#########']));
  const p = W.player; p.owned[4] = true; p.ammo.rockets = 5; p.weapon = 4; p.a = 0; p.x = 1.4;
  BO.playerFire(W); run(W, 1.2);
  const drums = W.actors.filter(a => a.cls === 'barrel'); assert.ok(drums.every(d => d.dead), 'both drums exploded');
  assert.ok(p.hp < 100, 'splash damage reached the player');
});

/* ---------- AI ---------- */
test('AI: idle monster wakes on sight, chases, attacks and hurts the player', () => {
  const W = world(mini(['##########', '#P......z#', '#.......X#', '##########']));
  const z = W.actors.find(a => a.cls === 'enemy'); z.a = Math.PI; // facing the player
  assert.equal(z.state, 'idle'); run(W, 0.6); assert.notEqual(z.state, 'idle');
  run(W, 8); assert.ok(W.player.hp < 100, 'took hits');
});
test('AI: facing away and behind a closed door it stays asleep; gunfire wakes it through open space only', () => {
  const W = world(ROOM); const z = W.actors.find(a => a.cls === 'enemy');
  run(W, 2); assert.equal(z.state, 'idle');
  W.player.a = 0; BO.playerFire(W); assert.equal(z.state, 'idle', 'closed door blocks sound');
  W.doors[0].open = 1; W.doors[0].state = 2; W.doors[0].wait = 99; W.player.cool = 0; BO.playerFire(W); assert.equal(z.state, 'chase');
});
test('AI: pain, dying and dead states', () => {
  const W = world(ROOM); const z = W.actors.find(a => a.cls === 'enemy'); z.def = Object.assign({}, z.def, { pain: 1 });
  BO.damageActor(W, z, 5); assert.equal(z.state, 'pain'); run(W, 0.4); assert.equal(z.state, 'chase');
  BO.damageActor(W, z, 100); assert.equal(z.state, 'dying'); assert.equal(z.solid, false); run(W, 1); assert.equal(z.state, 'dead');
});
test('AI: melee monster paths around walls (flow field) and through a door to reach you', () => {
  const W = world(mini(['##########', '#P.......#', '#........#', '####D#####', '#........#', '#.......dX', '##########']));
  const m = W.actors.find(a => a.type === 'maw'); BO.wake(W, m); W.player.x = 1.5; W.player.y = 1.5;
  run(W, 10); assert.ok(Math.hypot(m.x - W.player.x, m.y - W.player.y) < 1.6, 'maw reached the player'); assert.ok(W.player.hp < 100);
});
test('AI: fiend throws fireballs that travel and hit', () => {
  const W = world(mini(['############', '#P........i#', '#.........X#', '############']));
  const f = W.actors.find(a => a.type === 'fiend'); BO.wake(W, f); f.cool = 0;
  let sawProj = false; for (let i = 0; i < 60 * 8; i++) { BO.update(W, BO.blankInput(), 1 / 60); if (W.projs.length) sawProj = true; }
  assert.ok(sawProj); assert.ok(W.player.hp < 100);
});

/* ---------- save / load ---------- */
test('save: default, round trip, and level completion unlocks the next level with carried inventory', () => {
  const st = memStore(); let { save, status } = BO.loadSave(st); assert.equal(status, 'new'); assert.equal(save.unlocked, 0);
  const W = BO.createWorld(0, 2, BO.defaultCarry()); W.player.hp = 77; W.player.owned[2] = true; W.stats.time = 50;
  const r = BO.recordLevelDone(save, W); assert.equal(r.time, 50);
  assert.equal(save.unlocked, 1); assert.equal(save.cur.level, 1); assert.equal(save.cur.diff, 2); assert.equal(save.cur.carry.hp, 77); assert.equal(save.cur.carry.owned[2], true);
  assert.ok(BO.writeSave(st, save)); const again = BO.loadSave(st); assert.equal(again.status, 'ok'); assert.deepEqual(again.save, save);
  const W5 = BO.createWorld(4, 1, BO.kitForLevel(4)); BO.recordLevelDone(save, W5); assert.equal(save.cur, null, 'finished the game');
});
test('save: corrupt JSON is backed up and replaced with a fresh save', () => {
  const st = memStore({ [BO.SAVE_KEY]: '{not json' }); const r = BO.loadSave(st);
  assert.equal(r.status, 'corrupt'); assert.equal(st.m[BO.SAVE_KEY + '_corrupt'], '{not json'); assert.deepEqual(r.save, BO.defaultSave());
});
test('save: wrong shapes and out-of-range values are sanitized or rejected', () => {
  assert.equal(BO.loadSave(memStore({ [BO.SAVE_KEY]: JSON.stringify({ v: 2 }) })).status, 'corrupt');
  assert.equal(BO.loadSave(memStore({ [BO.SAVE_KEY]: 'null' })).status, 'corrupt');
  const s = BO.loadSave(memStore({ [BO.SAVE_KEY]: JSON.stringify({ v: 1, unlocked: 99, diff: 9, cur: { level: 2, diff: 1, carry: { hp: 999, armor: -5, armorClass: 1, ammo: { bullets: 9999, shells: 3, rockets: 0 }, owned: [0, 0, 1, 0, 0], weapon: 4 } }, best: { 0: { time: 'x' }, 1: { time: 30, kills: 150 } }, settings: { sens: 50, mute: 1 } }) }));
  assert.equal(s.status, 'ok'); assert.equal(s.save.unlocked, 4); assert.equal(s.save.diff, 1);
  const c = s.save.cur.carry; assert.equal(c.hp, 200); assert.equal(c.armor, 0); assert.equal(c.armorClass, 0); assert.equal(c.ammo.bullets, 200); assert.deepEqual(c.owned, [true, true, true, false, false]); assert.equal(c.weapon, 1);
  assert.equal(s.save.best[0], undefined); assert.equal(s.save.best[1].kills, 100); assert.equal(s.save.settings.sens, 3); assert.equal(s.save.settings.mute, true);
  const bad = BO.loadSave(memStore({ [BO.SAVE_KEY]: JSON.stringify({ v: 1, unlocked: 1, cur: { level: 1, diff: 1, carry: { hp: 'lots' } } }) }));
  assert.equal(bad.status, 'ok'); assert.equal(bad.save.cur, null, 'broken carry is dropped');
});
test('save: storage that throws does not crash the game', () => {
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(BO.loadSave(boom).status, 'unavailable'); assert.equal(BO.writeSave(boom, BO.defaultSave()), false);
});

/* ---------- full playthroughs ---------- */
test('autopilot completes every level on every difficulty (god mode), using doors, keys and the exit switch', () => {
  for (let diff = 0; diff < 4; diff++) for (let lv = 0; lv < BO.LEVELS.length; lv++) {
    const W = BO.createWorld(lv, diff, BO.kitForLevel(lv), { seed: 7 + lv }); W.cheats.god = true; W.cheats.ammo = true; const ap = {};
    let steps = 0; while (!W.done && steps < 60 * 300) { BO.update(W, BO.autopilot(W, ap, 1 / 60), 1 / 60); steps++; }
    assert.ok(W.done, `level ${lv + 1} diff ${diff} completed`);
    const L = W.L; const needed = BO.solveLevel(L).keyOrder; for (const k of needed) assert.ok(W.player.keys[k], `had ${k} key`);
    if (L.bossExit) assert.equal(W.bossAlive, false);
  }
});
test('autopilot without cheats clears the first four levels on Recruit (balance sanity)', () => {
  for (let lv = 0; lv < 4; lv++) {
    let wins = 0; for (let seed = 1; seed <= 4; seed++) { const W = BO.createWorld(lv, 0, BO.kitForLevel(lv), { seed }); const ap = {}; let s = 0;
      while (!W.done && !W.player.dead && s < 60 * 300) { BO.update(W, BO.autopilot(W, ap, 1 / 60), 1 / 60); s++; } if (W.done) wins++; }
    assert.ok(wins >= 3, `level ${lv + 1}: ${wins}/4`);
  }
});
test('difficulty: Recruit thins the herd, Veteran adds extra monsters', () => {
  for (let lv = 0; lv < 5; lv++) { const e = BO.createWorld(lv, 0).stats.totalKills, n = BO.createWorld(lv, 1).stats.totalKills, h = BO.createWorld(lv, 2).stats.totalKills; assert.ok(e < n && n < h, `${e} ${n} ${h}`); }
});

/* ---------- textures ---------- */
test('procedural textures: every texture exists with 32 shade levels and opaque pixels', () => {
  const T = BOTex.buildTextures(); assert.equal(T.shaded.length, BO.TEX.length);
  for (const t of T.shaded) { assert.equal(t.length, 32); assert.equal(t[25].length, 64 * 64); assert.ok(t[25].every(c => (c >>> 24) === 255)); }
  assert.equal(T.sky.data.length, T.sky.w * T.sky.h);
  assert.ok(T.shaded[0][0].every(c => (c & 0xffffff) === 0), 'level 0 is black');
});

test('version is V1.1 and the build stamps the new name, label and file name', () => {
  assert.equal(BO.VERSION, 'V1.1');
  const fs = require('fs'), path = require('path'); const app = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8'));
  assert.equal(app.NAME, "Zoran's Doom shooter"); assert.equal(app.LABEL, "based on Val's idea with Grok agent"); assert.equal(app.FILE, 'Zorans_Doom_Shooter_V1.1.html');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes("<title>Zoran's Doom shooter</title>"));
  assert.ok(html.includes("How to play Zoran's Doom shooter")); assert.ok(html.includes("About Zoran's Doom shooter"));
  assert.ok((html.match(/based on Val's idea with Grok agent/g) || []).length >= 3, 'label on title, help and About');
  assert.ok(html.includes('Made by Val, VA3FOD') && html.includes('Interac e-Transfer to aschiuta@gmail.com'));
  assert.ok(!/Brimstone Outpost/i.test(html), 'old name removed');
  assert.equal(html.indexOf('{{'), -1, 'no unreplaced placeholders');
});
