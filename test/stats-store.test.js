/*
 * Career stats store. Run: node --test test/stats-store.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../stats-store.js');

function fresh() {
  return S.createStatsStore(S.memoryStorage());
}

test('recording a clear stores the sector bests and the all-time totals', () => {
  const stats = fresh();
  const summary = stats.record({
    sector: 0,
    difficulty: 'soldier',
    cleared: true,
    time: 95.2,
    kills: 8,
    shotsFired: 20,
    shotsHit: 14
  });
  assert.equal(summary.bestTime, true);
  assert.equal(summary.bestKills, true);
  assert.equal(summary.bestAccuracy, true);
  assert.equal(summary.firstClear, true);

  const snap = stats.snapshot();
  assert.equal(snap.totals.levelsCompleted, 1);
  assert.equal(snap.totals.kills, 8);
  assert.equal(snap.totals.shotsFired, 20);
  assert.equal(snap.totals.shotsHit, 14);
  assert.equal(snap.totals.playTime, 95.2);
  assert.equal(snap.totals.deaths, 0);
  assert.equal(snap.sectors['0'].completed.soldier, true);
  assert.equal(snap.sectors['0'].bestTime.soldier, 95.2);
  assert.equal(snap.sectors['0'].bestKills.soldier, 8);
  assert.equal(snap.sectors['0'].bestAccuracy.soldier, 14 / 20);
});

test('a faster clear replaces the best time and a slower one does not', () => {
  const stats = fresh();
  stats.record({ sector: 1, difficulty: 'veteran', cleared: true, time: 80, kills: 6, shotsFired: 10, shotsHit: 5 });
  const slower = stats.record({ sector: 1, difficulty: 'veteran', cleared: true, time: 100, kills: 9, shotsFired: 12, shotsHit: 9 });
  assert.equal(slower.bestTime, false);
  assert.equal(slower.bestKills, true);
  assert.equal(slower.firstClear, false);
  assert.equal(stats.snapshot().sectors['1'].bestTime.veteran, 80);
  assert.equal(stats.snapshot().sectors['1'].bestKills.veteran, 9);

  const faster = stats.record({ sector: 1, difficulty: 'veteran', cleared: true, time: 70, kills: 4, shotsFired: 8, shotsHit: 4 });
  assert.equal(faster.bestTime, true);
  assert.equal(stats.snapshot().sectors['1'].bestTime.veteran, 70);
  assert.equal(stats.snapshot().sectors['1'].bestKills.veteran, 9);
  assert.equal(stats.snapshot().totals.levelsCompleted, 3);
});

test('a second sector adds to the totals and keeps its own difficulty record', () => {
  const stats = fresh();
  stats.record({ sector: 0, difficulty: 'recruit', cleared: true, time: 40, kills: 3, shotsFired: 6, shotsHit: 3 });
  stats.record({ sector: 2, difficulty: 'inferno', cleared: true, time: 150, kills: 11, shotsFired: 30, shotsHit: 12 });
  const snap = stats.snapshot();
  assert.equal(snap.totals.levelsCompleted, 2);
  assert.equal(snap.totals.kills, 14);
  assert.equal(snap.totals.shotsFired, 36);
  assert.equal(snap.totals.shotsHit, 15);
  assert.equal(snap.totals.playTime, 190);
  assert.equal(snap.sectors['0'].completed.inferno, undefined);
  assert.equal(snap.sectors['2'].completed.inferno, true);
  assert.equal(snap.sectors['0'].completed.recruit, true);
  assert.equal(snap.sectors['2'].bestAccuracy.inferno, 12 / 30);
});

test('a death adds kills, shots, time, and a death, and does not set a best time', () => {
  const stats = fresh();
  stats.record({ sector: 0, difficulty: 'soldier', cleared: true, time: 50, kills: 4, shotsFired: 8, shotsHit: 4 });
  const death = stats.record({
    sector: 0,
    difficulty: 'soldier',
    cleared: false,
    died: true,
    time: 20,
    kills: 2,
    shotsFired: 5,
    shotsHit: 1
  });
  assert.equal(death.bestTime, false);
  assert.equal(death.bestAccuracy, false);
  const snap = stats.snapshot();
  assert.equal(snap.totals.deaths, 1);
  assert.equal(snap.totals.levelsCompleted, 1);
  assert.equal(snap.totals.kills, 6);
  assert.equal(snap.totals.shotsFired, 13);
  assert.equal(snap.totals.shotsHit, 5);
  assert.equal(snap.totals.playTime, 70);
  assert.equal(snap.sectors['0'].bestTime.soldier, 50);
  assert.equal(snap.sectors['0'].bestKills.soldier, 4);
  assert.equal(snap.sectors['0'].bestAccuracy.soldier, 0.5);
});

test('quitting counts the attempt without counting a death or a clear', () => {
  const stats = fresh();
  stats.record({ sector: 3, difficulty: 'soldier', cleared: false, died: false, time: 12, kills: 1, shotsFired: 2, shotsHit: 1 });
  const snap = stats.snapshot();
  assert.equal(snap.totals.deaths, 0);
  assert.equal(snap.totals.levelsCompleted, 0);
  assert.equal(snap.totals.kills, 1);
  assert.equal(snap.totals.playTime, 12);
  assert.equal(snap.sectors['3'].completed.soldier, undefined);
  assert.equal(snap.sectors['3'].bestTime.soldier, undefined);
  assert.equal(snap.sectors['3'].bestKills.soldier, 1);
});

test('reset clears the record and the next session starts from zero', () => {
  const storage = S.memoryStorage();
  const stats = S.createStatsStore(storage);
  stats.record({ sector: 0, difficulty: 'soldier', cleared: true, died: false, time: 30, kills: 5, shotsFired: 9, shotsHit: 7 });
  stats.reset();
  const snap = stats.snapshot();
  assert.equal(snap.totals.levelsCompleted, 0);
  assert.equal(snap.totals.kills, 0);
  assert.equal(snap.totals.shotsFired, 0);
  assert.equal(snap.totals.shotsHit, 0);
  assert.equal(snap.totals.playTime, 0);
  assert.equal(snap.totals.deaths, 0);
  assert.deepEqual(snap.sectors, {});

  const reloaded = S.createStatsStore(storage);
  assert.equal(reloaded.snapshot().totals.kills, 0);
});

test('a saved record survives a new store on the same storage', () => {
  const storage = S.memoryStorage();
  const first = S.createStatsStore(storage);
  first.record({ sector: 4, difficulty: 'recruit', cleared: true, time: 200, kills: 12, shotsFired: 40, shotsHit: 25 });
  const second = S.createStatsStore(storage);
  const snap = second.snapshot();
  assert.equal(second.corrupt, false);
  assert.equal(snap.totals.levelsCompleted, 1);
  assert.equal(snap.totals.kills, 12);
  assert.equal(snap.sectors['4'].bestTime.recruit, 200);
  assert.equal(snap.sectors['4'].completed.recruit, true);
});

test('corrupt JSON falls back to an empty record and keeps the bad text', () => {
  const storage = S.memoryStorage();
  storage.setItem(S.STATS_KEY, '{not json');
  const stats = S.createStatsStore(storage);
  assert.equal(stats.corrupt, true);
  assert.equal(stats.snapshot().totals.kills, 0);
  assert.equal(stats.snapshot().totals.levelsCompleted, 0);
  assert.equal(storage.getItem(S.CORRUPT_KEY), '{not json');

  stats.record({ sector: 0, difficulty: 'soldier', cleared: true, time: 15, kills: 3, shotsFired: 4, shotsHit: 2 });
  const again = S.createStatsStore(storage);
  assert.equal(again.corrupt, false);
  assert.equal(again.snapshot().totals.kills, 3);
  assert.equal(again.snapshot().sectors['0'].bestTime.soldier, 15);
});

test('a hit count cannot exceed the shots fired in one attempt', () => {
  const stats = fresh();
  stats.record({ sector: 0, difficulty: 'soldier', cleared: true, time: 10, kills: 1, shotsFired: 3, shotsHit: 9 });
  assert.equal(stats.snapshot().totals.shotsHit, 3);
  assert.equal(stats.snapshot().sectors['0'].bestAccuracy.soldier, 1);
});
