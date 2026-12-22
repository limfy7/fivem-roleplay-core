/** @typedef {import('./types').Vec3} Vec3 */

const PICKUP_RANGE = 2.5; // метры, проверяется на сервере

/**
 * Корректная ли точка: объект с тремя конечными числами x, y, z.
 * @param {unknown} p
 * @returns {p is Vec3}
 */
function isValidPos(p) {
  if (typeof p !== 'object' || p === null) return false;
  const { x, y, z } = /** @type {Record<string, unknown>} */ (p);
  return [x, y, z].every((n) => typeof n === 'number' && Number.isFinite(n));
}

/**
 * Расстояние между двумя точками в метрах.
 * @param {Vec3} a
 * @param {Vec3} b
 * @returns {number}
 */
function distance3d(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/**
 * Можно ли игроку в точке playerPos поднять предмет, лежащий в itemPos.
 * @param {unknown} playerPos Позиция, которую вернул сервер (проверяется на всякий случай)
 * @param {unknown} itemPos
 * @param {number} [range]
 * @returns {boolean}
 */
function canPickup(playerPos, itemPos, range = PICKUP_RANGE) {
  if (!isValidPos(playerPos) || !isValidPos(itemPos)) return false;
  return distance3d(playerPos, itemPos) <= range;
}

module.exports = { PICKUP_RANGE, isValidPos, distance3d, canPickup };