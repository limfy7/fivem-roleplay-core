const test = require('node:test');
const assert = require('node:assert/strict');
const { totalWeight, canCarry, checkTransfer } = require('../lib/inventory');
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

const base = {
  fromId: 1,
  toId: 2,
  itemName: 'water',
  amount: 3,
  sourceRows: rows,
  targetRows: [],
  items: ITEMS,
  maxWeight: 30000,
};

test('checkTransfer: обычная передача разрешена', () => {
  assert.deepEqual(checkTransfer(base), { ok: true });
});

test('checkTransfer: нельзя передавать самому себе', () => {
  assert.deepEqual(checkTransfer({ ...base, toId: 1 }), { ok: false, reason: 'self' });
});

test('checkTransfer: неизвестный предмет', () => {
  assert.deepEqual(checkTransfer({ ...base, itemName: 'constructor' }), { ok: false, reason: 'unknown_item' });
});

test('checkTransfer: у отправителя не хватает', () => {
  assert.deepEqual(checkTransfer({ ...base, amount: 6 }), { ok: false, reason: 'not_enough' });
  assert.deepEqual(checkTransfer({ ...base, sourceRows: [] }), { ok: false, reason: 'not_enough' });
});

test('checkTransfer: передать ровно всё, что есть, можно', () => {
  assert.deepEqual(checkTransfer({ ...base, amount: 5 }), { ok: true });
});

test('checkTransfer: у получателя не хватит веса', () => {
  const full = [{ item: 'bread', amount: 100 }]; // 100 * 300 = 30000, лимит исчерпан
  assert.deepEqual(checkTransfer({ ...base, targetRows: full }), { ok: false, reason: 'too_heavy' });
});