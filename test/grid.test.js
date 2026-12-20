const test = require('node:test');
const assert = require('node:assert/strict');
const { createGrid, fits, occupy, findFreeSpot, layoutItems, planMove, hasRoomFor } = require('../lib/grid');
const { ITEMS } = require('../lib/config');

test('fits: границы сетки', () => {
  const grid = createGrid(10, 6);
  assert.equal(fits(grid, 0, 0, 1, 2), true);
  assert.equal(fits(grid, 9, 5, 1, 2), false);  // вылезает вниз
  assert.equal(fits(grid, 10, 0, 1, 1), false); // за правым краем
  assert.equal(fits(grid, -1, 0, 1, 1), false); // за левым краем
});

test('occupy: занятые клетки больше не свободны', () => {
  const grid = createGrid(10, 6);
  occupy(grid, 0, 0, 1, 2);
  assert.equal(fits(grid, 0, 1, 1, 1), false);
  assert.equal(fits(grid, 1, 0, 1, 1), true);
});

test('findFreeSpot: пустая сетка, первое место (0,0); полная сетка, null', () => {
  assert.deepEqual(findFreeSpot(createGrid(3, 2), 1, 1), { x: 0, y: 0 });
  const full = createGrid(1, 1);
  occupy(full, 0, 0, 1, 1);
  assert.equal(findFreeSpot(full, 1, 1), null);
});

test('layoutItems: вода 1x2 и соседние предметы не пересекаются', () => {
  const rows = [
    { item: 'water', amount: 5 },
    { item: 'bread', amount: 2 },
    { item: 'bandage', amount: 1 },
  ];
  const { placed, overflow } = layoutItems(rows, ITEMS, 10, 6);
  assert.equal(overflow.length, 0);
  assert.deepEqual([placed[0].x, placed[0].y, placed[0].w, placed[0].h], [0, 0, 1, 2]);
  assert.deepEqual([placed[1].x, placed[1].y], [1, 0]);
  assert.deepEqual([placed[2].x, placed[2].y], [2, 0]);
});

test('layoutItems: что не влезло, уходит в overflow', () => {
  const rows = [{ item: 'water', amount: 1 }, { item: 'bread', amount: 1 }];
  const { placed, overflow } = layoutItems(rows, ITEMS, 1, 1); // сетка 1x1
  assert.equal(overflow.length, 1);
  assert.equal(overflow[0].item, 'water');
  assert.equal(placed.length, 1);
  assert.equal(placed[0].item, 'bread');
});

test('layoutItems: неизвестный предмет пропускается', () => {
  for (const name of ['ghost', 'constructor']) {
    const { placed, overflow } = layoutItems([{ item: name, amount: 1 }], ITEMS, 10, 6);
    assert.deepEqual(placed, []);
    assert.deepEqual(overflow, []);
  }
});

test('layoutItems: сохранённые позиции учитываются', () => {
  const rows = [
    { item: 'bread', amount: 1, pos_x: 5, pos_y: 3 },
    { item: 'water', amount: 1, pos_x: null, pos_y: null },
  ];
  const { placed } = layoutItems(rows, ITEMS, 10, 6);
  const bread = placed.find((p) => p.item === 'bread');
  const water = placed.find((p) => p.item === 'water');
  assert.deepEqual([bread.x, bread.y], [5, 3]);
  assert.deepEqual([water.x, water.y], [0, 0]);
});

test('layoutItems: позиция вне сетки или занятая игнорируется', () => {
  const rows = [
    { item: 'water', amount: 1, pos_x: 0, pos_y: 0 },
    { item: 'bread', amount: 1, pos_x: 0, pos_y: 1 },    // занято водой
    { item: 'bandage', amount: 1, pos_x: 99, pos_y: 99 }, // вне сетки
  ];
  const { placed } = layoutItems(rows, ITEMS, 10, 6);
  assert.equal(placed.length, 3);
  const bread = placed.find((p) => p.item === 'bread');
  const bandage = placed.find((p) => p.item === 'bandage');
  assert.deepEqual([bread.x, bread.y], [1, 0]);
  assert.deepEqual([bandage.x, bandage.y], [2, 0]);
});

const base = [
  { item: 'water', amount: 1, pos_x: 0, pos_y: 0 },
  { item: 'bread', amount: 1, pos_x: 1, pos_y: 0 },
];

test('planMove: на свободное место', () => {
  const r = planMove(base, ITEMS, 10, 6, 'bread', 5, 5);
  assert.equal(r.ok, true);
  const bread = r.placed.find((p) => p.item === 'bread');
  assert.deepEqual([bread.x, bread.y], [5, 5]);
});

test('planMove: на клетку, занятую другим предметом, нельзя', () => {
  assert.deepEqual(planMove(base, ITEMS, 10, 6, 'water', 1, 0), { ok: false, reason: 'blocked' });
});

test('planMove: за границы сетки нельзя', () => {
  assert.equal(planMove(base, ITEMS, 10, 6, 'water', 0, 5).reason, 'blocked'); // вода 1x2 вылезает вниз
  assert.equal(planMove(base, ITEMS, 10, 6, 'bread', 10, 0).reason, 'blocked');
  assert.equal(planMove(base, ITEMS, 10, 6, 'bread', -1, 0).reason, 'blocked');
});

test('planMove: сдвиг частично на свою же старую клетку разрешён', () => {
  assert.equal(planMove(base, ITEMS, 10, 6, 'water', 0, 1).ok, true);
});

test('planMove: неизвестный предмет и предмет не из инвентаря', () => {
  assert.equal(planMove(base, ITEMS, 10, 6, 'constructor', 3, 3).reason, 'unknown_item');
  assert.equal(planMove(base, ITEMS, 10, 6, 'bandage', 3, 3).reason, 'not_placed');
});

test('planMove: мусорные координаты', () => {
  for (const bad of [NaN, 1.5, '3', null, undefined, Infinity]) {
    assert.equal(planMove(base, ITEMS, 10, 6, 'bread', bad, 0).reason, 'bad_position');
  }
});

test('hasRoomFor: на пустой сетке место есть', () => {
  assert.equal(hasRoomFor([], ITEMS, 10, 6, 'water'), true);
});

test('hasRoomFor: стопка уже есть, новое место не нужно', () => {
  const rows = [{ item: 'bread', amount: 1 }];
  assert.equal(hasRoomFor(rows, ITEMS, 1, 1, 'bread'), true);
});

test('hasRoomFor: сетка заполнена, нового предмета нет места', () => {
  const rows = [{ item: 'bread', amount: 1 }];
  assert.equal(hasRoomFor(rows, ITEMS, 1, 1, 'bandage'), false);
});