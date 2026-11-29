// Запуск: node --test tests/calc.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/calc.js');
const { byId } = require('../js/movements.js');

const near = (a, b, eps = 0.06) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

test('контрольный пример 225 × 5 по всем формулам', () => {
  const expected = { epley: 262.5, brzycki: 253.1, lander: 255.8, lombardi: 264.3, mayhew: 267.8, oconner: 253.1, wathan: 262.3, brown: 258.5 };
  for (const [key, v] of Object.entries(expected)) near(C.formulaValue(key, 225, 5), v);
});

test('r = 1 → 1ПМ = вес', () => {
  for (const key of C.ORDER) assert.equal(C.formulaValue(key, 140, 1), 140);
  const res = C.estimate({ w: 140, r: 1, sex: 'm' }, byId.bench);
  assert.equal(res.total, 140);
  assert.equal(res.confidence, 'high');
});

test('RPE: 150 × 5 @ 8 → 185', () => {
  const res = C.estimate({ w: 150, r: 5, rpe: 8, sex: 'm', level: 'exp' }, byId.squat);
  assert.equal(res.method, 'rpe');
  near(res.total, 184.96, 0.05);
});

test('RPE: интерполяция по 0,5', () => {
  near(C.rpePercent(7.5), (81.1 + 78.6) / 2, 1e-9);
  assert.ok(C.rpePercent(13) < C.rpePercent(12)); // без скачка за пределами таблицы
});

test('подтягивания: вычитается вес тела', () => {
  const res = C.estimate({ w: 20, r: 5, bw: 80, sex: 'm' }, byId.pullup);
  near(res.total, 116.67, 0.01);
  near(res.added, 36.67, 0.01);
});

test('гравитрон: нагрузка = вес тела − противовес', () => {
  const res = C.estimate({ w: 30, r: 5, bw: 70, bwMode: 'assist', sex: 'f' }, byId.pullup);
  assert.equal(res.load, 40);
  assert.equal(res.primaryKey, 'brzycki');
});

test('олимпийские: r > 3 не считаются', () => {
  assert.equal(C.estimate({ w: 100, r: 4, sex: 'm' }, byId.olympic).ok, false);
  assert.equal(C.estimate({ w: 100, r: 3, sex: 'm' }, byId.olympic).ok, true);
});

test('Reynolds для жима при r = 5', () => {
  const res = C.estimate({ w: 100, r: 5, sex: 'm' }, byId.bench);
  near(res.reynolds, 113.77, 0.01);
});

test('калибровка умножает результат', () => {
  const a = C.estimate({ w: 100, r: 5, sex: 'm' }, byId.bench);
  const b = C.estimate({ w: 100, r: 5, sex: 'm', k: 1.05, hasK: true }, byId.bench);
  near(b.total, a.total * 1.05, 1e-9);
  assert.equal(b.confidence, 'high');
});

test('вес на N повторов: обратная задача сходится', () => {
  const total = C.formulaValue('epley', 100, 6);
  near(C.weightForReps('epley', total, 6), 100, 1e-9);
});
