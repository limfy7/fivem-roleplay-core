// Описания типов для проверки через JSDoc и tsc (код во время работы не используется).

/**
 * Описание предмета.
 * @typedef {Object} ItemDef
 * @property {string} label Название для игрока
 * @property {number} weight Вес одной штуки в граммах
 * @property {number} w Ширина в клетках сетки
 * @property {number} h Высота в клетках сетки
 */

/** @typedef {Record<string, ItemDef>} ItemMap Предметы по их коду (water, bread, ...) */

/**
 * Строка инвентаря, как она лежит в базе.
 * @typedef {Object} InventoryRow
 * @property {string} item Код предмета
 * @property {number} amount Количество
 * @property {number | null} [pos_x] Сохранённая клетка по горизонтали
 * @property {number | null} [pos_y] Сохранённая клетка по вертикали
 */

/**
 * Предмет, размещённый на сетке.
 * @typedef {Object} PlacedItem
 * @property {string} item
 * @property {string} label
 * @property {number} amount
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 */

/** @typedef {boolean[][]} Grid Сетка клеток: true означает «занято» */

/** @typedef {{ x: number, y: number, z: number }} Vec3 Точка в мире */

/** @typedef {'self' | 'unknown_item' | 'not_enough' | 'too_heavy'} TransferError */
/** @typedef {'unknown_item' | 'not_placed' | 'bad_position' | 'blocked'} MoveError */

module.exports = {};