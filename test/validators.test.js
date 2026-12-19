const test = require('node:test');
const assert = require('node:assert/strict');
const { isValidName, parseIntInRange, isKnownItem } = require('../lib/validators');
const { ITEMS } = require('../lib/config');

test('isValidName: принимает нормальные имена', () => {
  assert.equal(isValidName('Иван'), true);
  assert.equal(isValidName('John'), true);
});

test('isValidName: отвергает слишком короткие и длинные', () => {
  assert.equal(isValidName('А'), false);
  assert.equal(isValidName('А'.repeat(21)), false);
});

test('isValidName: отвергает цифры, пробелы, SQL и не-строки', () => {
  assert.equal(isValidName('Ivan1'), false);
  assert.equal(isValidName('Иван Иванов'), false);
  assert.equal(isValidName("x'; DROP TABLE characters;--"), false);
  assert.equal(isValidName(undefined), false);
  assert.equal(isValidName(42), false);
});

test('parseIntInRange: принимает числа и числовые строки', () => {
  assert.equal(parseIntInRange('500', 1, 1000), 500);
  assert.equal(parseIntInRange(500, 1, 1000), 500);
});

test('parseIntInRange: отвергает мусор', () => {
  for (const bad of ['-5', 'abc', '1e3', '0x10', '5.5', '', '  ', undefined, null, {}, '0']) {
    assert.equal(parseIntInRange(bad, 1, 1000), null, `должно отвергнуть: ${String(bad)}`);
  }
});

test('parseIntInRange: границы включены, за границами null', () => {
  assert.equal(parseIntInRange('1', 1, 1000), 1);
  assert.equal(parseIntInRange('1000', 1, 1000), 1000);
  assert.equal(parseIntInRange('1001', 1, 1000), null);
});

test('isKnownItem: знает предметы из конфига, но не служебные слова', () => {
  assert.equal(isKnownItem(ITEMS, 'water'), true);
  assert.equal(isKnownItem(ITEMS, 'constructor'), false);
  assert.equal(isKnownItem(ITEMS, '__proto__'), false);
  assert.equal(isKnownItem(ITEMS, undefined), false);
});