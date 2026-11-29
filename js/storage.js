/* Хранилище в браузере: подходы, тесты 1ПМ, настройки. Без регистрации; бэкап — экспорт JSON. */
(function (root) {
  'use strict';
  const KEY = 'get1repmax.v1';
  let mem = null;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function normalize(d) {
    d = d && typeof d === 'object' ? d : {};
    return {
      version: 1,
      sets: Array.isArray(d.sets) ? d.sets.filter(x => x && x.id) : [],
      tests: Array.isArray(d.tests) ? d.tests.filter(x => x && x.id && x.estimate > 0 && x.fact > 0) : [],
      settings: d.settings && typeof d.settings === 'object' ? d.settings : {}
    };
  }
  function load() {
    if (mem) return mem;
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* приватный режим или битые данные */ }
    mem = normalize(d);
    return mem;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch (e) { return false; }
  }

  const api = {
    getSettings: () => load().settings,
    setSettings(patch) { Object.assign(load().settings, patch); save(); },

    getSets: () => load().sets,
    addSet(set) { const s = Object.assign({ id: uid(), date: new Date().toISOString() }, set); load().sets.push(s); save(); return s; },
    deleteSet(id) { const d = load(); d.sets = d.sets.filter(s => s.id !== id); save(); },
    clearSets() { load().sets = []; save(); },

    addTest(t) { const s = Object.assign({ id: uid(), date: new Date().toISOString() }, t); load().tests.push(s); save(); return s; },
    resetCalibration(key) { const d = load(); d.tests = d.tests.filter(t => t.key !== key); save(); },

    /* k = взвешенное среднее последних 5 тестов (свежие весят больше), границы 0,85–1,20 */
    calibration(key) {
      const tests = load().tests.filter(t => t.key === key)
        .sort((a, b) => a.date.localeCompare(b.date)).slice(-5);
      if (!tests.length) return { k: 1, n: 0, has: false, warn: false, tests };
      let s = 0, sw = 0, outlier = false;
      tests.forEach((t, i) => {
        const ratio = t.fact / t.estimate;
        if (ratio < 0.85 || ratio > 1.2) outlier = true;
        s += ratio * (i + 1); sw += i + 1;
      });
      const rawK = s / sw;
      const k = Math.min(1.2, Math.max(0.85, rawK));
      return { k, rawK, n: tests.length, has: true, warn: outlier || k !== rawK, tests };
    },

    exportData: () => JSON.parse(JSON.stringify(Object.assign({ app: 'get1repmax', exported: new Date().toISOString() }, load()))),
    importData(obj) {
      const inc = normalize(obj);
      const d = load();
      const ids = new Set(d.sets.map(s => s.id)), tids = new Set(d.tests.map(t => t.id));
      const newSets = inc.sets.filter(s => !ids.has(s.id));
      const newTests = inc.tests.filter(t => !tids.has(t.id));
      d.sets.push(...newSets); d.tests.push(...newTests);
      d.sets.sort((a, b) => String(a.date).localeCompare(String(b.date)));
      save();
      return { sets: newSets.length, tests: newTests.length };
    }
  };
  root.G1Storage = api;
})(typeof self !== 'undefined' ? self : this);
