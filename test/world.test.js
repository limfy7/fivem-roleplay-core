const test = require('node:test');
const assert = require('node:assert/strict');
const { distance3d, canPickup } = require('../lib/world');

test('distance3d: считает расстояние в пространстве', () => {
  assert.equal(distance3d({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
});

test('canPickup: в радиусе можно, за радиусом нельзя', () => {
  const item = { x: 10, y: 10, z: 30 };
  assert.equal(canPickup({ x: 10, y: 10, z: 30 }, item), true);
  assert.equal(canPickup({ x: 12.4, y: 10, z: 30 }, item), true);
  assert.equal(canPickup({ x: 12.6, y: 10, z: 30 }, item), false);
  assert.equal(canPickup({ x: 10, y: 10, z: 35 }, item), false); // далеко по высоте
});

test('canPickup: мусорные координаты отклоняются', () => {
  const item = { x: 0, y: 0, z: 0 };
  for (const bad of [null, undefined, {}, { x: NaN, y: 0, z: 0 }, { x: '0', y: 0, z: 0 }, { x: Infinity, y: 0, z: 0 }]) {
    assert.equal(canPickup(bad, item), false);
  }
});