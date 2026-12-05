/*
 * Career stats for Zoran Shooter.
 *
 * The running game already counts kills, sector time, and health for the
 * end-of-sector card. This store keeps those, plus shots and deaths, in
 * localStorage so they survive a reload.
 *
 * A clear sets the sector's best time and accuracy for that difficulty and
 * marks it complete. Any attempt (clear, death, or quit) adds to the
 * all-time totals and can raise the best kill count. A death is the only
 * attempt that adds to the death total.
 *
 * Corrupt JSON is kept aside and replaced with an empty record so the game
 * still starts.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ZoranStats = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STATS_KEY = 'zoran-shooter-stats';
  const CORRUPT_KEY = 'zoran-shooter-stats-corrupt';
  const STATS_VERSION = 1;

  function finite(n) {
    return typeof n === 'number' && Number.isFinite(n);
  }

  function num(value) {
    const n = typeof value === 'number' ? value : parseFloat(value);
    if (!finite(n) || n < 0) return 0;
    return n;
  }

  function whole(value) {
    return Math.round(num(value));
  }

  function emptyTotals() {
    return {
      levelsCompleted: 0,
      kills: 0,
      shotsFired: 0,
      shotsHit: 0,
      playTime: 0,
      deaths: 0
    };
  }

  function emptyData() {
    return { version: STATS_VERSION, totals: emptyTotals(), sectors: {} };
  }

  function sectorSlot() {
    return { bestTime: {}, bestKills: {}, bestAccuracy: {}, completed: {} };
  }

  function normalize(parsed) {
    const data = emptyData();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return data;
    const totals = parsed.totals && typeof parsed.totals === 'object' ? parsed.totals : {};
    data.totals.levelsCompleted = whole(totals.levelsCompleted);
    data.totals.kills = whole(totals.kills);
    data.totals.shotsFired = whole(totals.shotsFired);
    data.totals.shotsHit = Math.min(whole(totals.shotsHit), data.totals.shotsFired);
    data.totals.playTime = num(totals.playTime);
    data.totals.deaths = whole(totals.deaths);
    const sectors = parsed.sectors && typeof parsed.sectors === 'object' ? parsed.sectors : {};
    Object.keys(sectors).forEach(function (key) {
      const src = sectors[key];
      if (!src || typeof src !== 'object') return;
      const slot = sectorSlot();
      ['bestTime', 'bestKills', 'bestAccuracy', 'completed'].forEach(function (field) {
        const bag = src[field];
        if (!bag || typeof bag !== 'object') return;
        Object.keys(bag).forEach(function (diff) {
          if (field === 'completed') slot.completed[diff] = !!bag[diff];
          else if (field === 'bestKills') slot.bestKills[diff] = whole(bag[diff]);
          else if (bag[diff] != null && bag[diff] !== '') slot[field][diff] = num(bag[diff]);
        });
      });
      data.sectors[key] = slot;
    });
    return data;
  }

  function memoryStorage(initial) {
    const map = {};
    if (initial) {
      Object.keys(initial).forEach(function (key) {
        map[key] = initial[key];
      });
    }
    return {
      getItem: function (key) { return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null; },
      setItem: function (key, value) { map[key] = String(value); },
      removeItem: function (key) { delete map[key]; }
    };
  }

  function usableStorage(storage) {
    if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
      try {
        const probe = '__zoran_stats_probe';
        storage.setItem(probe, '1');
        storage.removeItem(probe);
        return storage;
      } catch (e) { /* fall through */ }
    }
    return memoryStorage();
  }

  function readRaw(storage) {
    try { return storage.getItem(STATS_KEY); } catch (e) { return null; }
  }

  function writeRaw(storage, data) {
    try { storage.setItem(STATS_KEY, JSON.stringify(data)); } catch (e) {}
  }

  function load(storage) {
    const raw = readRaw(storage);
    if (raw == null || raw === '') return { data: emptyData(), corrupt: false };
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.totals || typeof parsed.totals !== 'object') {
        throw new Error('unusable stats');
      }
      return { data: normalize(parsed), corrupt: false };
    } catch (e) {
      try { storage.setItem(CORRUPT_KEY, raw); } catch (err) {}
      const data = emptyData();
      writeRaw(storage, data);
      return { data: data, corrupt: true };
    }
  }

  function clone(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function difficultyId(value) {
    const id = String(value == null ? 'soldier' : value).replace(/[^a-z0-9_-]/gi, '').slice(0, 24);
    return id || 'soldier';
  }

  function createStatsStore(storage) {
    const store = usableStorage(storage);
    let state = load(store);

    function save() {
      writeRaw(store, state.data);
    }

    function record(attempt) {
      const run = attempt || {};
      const sectorKey = String(Math.max(0, Math.floor(num(run.sector))));
      const diff = difficultyId(run.difficulty);
      const cleared = !!run.cleared;
      const died = !!run.died;
      const kills = whole(run.kills);
      const shotsFired = whole(run.shotsFired);
      const shotsHit = Math.min(whole(run.shotsHit), shotsFired);
      const time = num(run.time);
      const accuracy = shotsFired > 0 ? shotsHit / shotsFired : null;

      const totals = state.data.totals;
      totals.kills += kills;
      totals.shotsFired += shotsFired;
      totals.shotsHit += shotsHit;
      totals.playTime += time;
      if (died) totals.deaths += 1;
      if (cleared) totals.levelsCompleted += 1;

      if (!state.data.sectors[sectorKey]) state.data.sectors[sectorKey] = sectorSlot();
      const sector = state.data.sectors[sectorKey];
      const summary = { bestTime: false, bestKills: false, bestAccuracy: false, firstClear: false };

      if (sector.bestKills[diff] == null || kills > sector.bestKills[diff]) {
        sector.bestKills[diff] = kills;
        summary.bestKills = true;
      }
      if (cleared) {
        if (!sector.completed[diff]) summary.firstClear = true;
        sector.completed[diff] = true;
        if (sector.bestTime[diff] == null || time < sector.bestTime[diff]) {
          sector.bestTime[diff] = time;
          summary.bestTime = true;
        }
        if (accuracy != null && (sector.bestAccuracy[diff] == null || accuracy > sector.bestAccuracy[diff])) {
          sector.bestAccuracy[diff] = accuracy;
          summary.bestAccuracy = true;
        }
      }

      save();
      return summary;
    }

    function reset() {
      state = { data: emptyData(), corrupt: false };
      save();
      return clone(state.data);
    }

    return {
      key: STATS_KEY,
      corruptKey: CORRUPT_KEY,
      get corrupt() { return state.corrupt; },
      snapshot: function () { return clone(state.data); },
      record: record,
      reset: reset
    };
  }

  return {
    STATS_KEY: STATS_KEY,
    CORRUPT_KEY: CORRUPT_KEY,
    STATS_VERSION: STATS_VERSION,
    memoryStorage: memoryStorage,
    createStatsStore: createStatsStore
  };
});
