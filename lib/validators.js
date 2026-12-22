const NAME_RE = /^[A-Za-zА-Яа-яЁё]{2,20}$/;

/**
 * Подходит ли значение как имя или фамилия персонажа.
 * @param {unknown} value Ввод игрока, поэтому тип заранее неизвестен
 * @returns {boolean}
 */
function isValidName(value) {
  return typeof value === 'string' && NAME_RE.test(value);
}

/**
 * Целое число от min до max. Принимает строку из чата ("500") или число.
 * @param {unknown} value Ввод игрока
 * @param {number} min
 * @param {number} max
 * @returns {number | null} Число или null, если ввод некорректен
 */
function parseIntInRange(value, min, max) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const s = String(value);
  if (!/^\d+$/.test(s)) return null; // только цифры: без минуса, точки, "1e3", "0x10"
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}

/**
 * Есть ли предмет с таким кодом в списке (служебные слова вроде "constructor" не считаются).
 * @param {Record<string, unknown>} items
 * @param {unknown} name Ввод игрока
 * @returns {boolean}
 */
function isKnownItem(items, name) {
  return typeof name === 'string' && Object.hasOwn(items, name);
}

module.exports = { isValidName, parseIntInRange, isKnownItem };