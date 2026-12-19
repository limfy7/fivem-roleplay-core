const test = require('node:test');
const assert = require('node:assert/strict');
const { totalWeight, canCarry } = require('../lib/inventory');
const { ITEMS } = require('../lib/config');

const rows = [
  { item: 'water', amount: 5 }, // 5 * 500 = 2500
  { item: 'bread', amount: 2 }, // 2 * 300 = 600
];

test('totalWeight: считает суммарный вес', () => {
  assert.equal(totalWeight(rows, ITEMS), 3100);
  assert.equal(totalWeight([], ITEMS), 0);
});

test('totalWeight: неизвестный предмет не ломает подсчёт', () => {
  assert.equal(totalWeight([{ item: 'ghost', amount: 3 }], ITEMS), 0);
  assert.equal(totalWeight([{ item: 'constructor', amount: 3 }], ITEMS), 0);
});

test('canCarry: ровно до лимита можно, на единицу больше нельзя', () => {
  assert.equal(canCarry(rows, ITEMS, 'water', 1, 3600), true);  // 3100 + 500 = 3600
  assert.equal(canCarry(rows, ITEMS, 'water', 1, 3599), false);
});