/** @typedef {import('./types').ItemMap} ItemMap */

/** @type {ItemMap} */
const ITEMS = {
  water:   { label: 'Бутылка воды', weight: 500, w: 1, h: 2 },
  bread:   { label: 'Хлеб',         weight: 300, w: 1, h: 1 },
  bandage: { label: 'Бинт',         weight: 100, w: 1, h: 1 },
};

module.exports = {
  ITEMS,
  GRID_COLS: 10,
  GRID_ROWS: 6,
  MAX_WEIGHT: 30000, // граммы (30 кг)
  MAX_STACK: 100,    // сколько штук можно выдать за раз
  AMOUNT_MAX: 1000000, // максимум одного перевода
  WORLD_TTL_MIN: 60, // через сколько минут предмет на земле пропадает
};