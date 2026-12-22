/** @typedef {import('./types').ItemMap} ItemMap */
/** @typedef {import('./types').InventoryRow} InventoryRow */
/** @typedef {import('./types').TransferError} TransferError */

/**
 * Суммарный вес предметов в граммах. Неизвестные предметы весят 0.
 * @param {InventoryRow[]} rows
 * @param {ItemMap} items
 * @returns {number}
 */
function totalWeight(rows, items) {
  return rows.reduce((sum, r) => sum + (items[r.item]?.weight ?? 0) * r.amount, 0);
}

/**
 * Поместится ли ещё amount штук предмета itemName по весу.
 * @param {InventoryRow[]} rows
 * @param {ItemMap} items
 * @param {string} itemName Код предмета (должен быть в items)
 * @param {number} amount
 * @param {number} maxWeight В граммах
 * @returns {boolean}
 */
function canCarry(rows, items, itemName, amount, maxWeight) {
  return totalWeight(rows, items) + items[itemName].weight * amount <= maxWeight;
}

/**
 * Проверка передачи предмета.
 * @param {Object} params
 * @param {number} params.fromId
 * @param {number} params.toId
 * @param {string} params.itemName
 * @param {number} params.amount
 * @param {InventoryRow[]} params.sourceRows Инвентарь отправителя
 * @param {InventoryRow[]} params.targetRows Инвентарь получателя
 * @param {ItemMap} params.items
 * @param {number} params.maxWeight
 * @returns {{ ok: true } | { ok: false, reason: TransferError }}
 */
function checkTransfer({ fromId, toId, itemName, amount, sourceRows, targetRows, items, maxWeight }) {
  if (fromId === toId) return { ok: false, reason: 'self' };
  if (!Object.hasOwn(items, itemName)) return { ok: false, reason: 'unknown_item' };

  const have = sourceRows.find((r) => r.item === itemName)?.amount ?? 0;
  if (have < amount) return { ok: false, reason: 'not_enough' };

  if (!canCarry(targetRows, items, itemName, amount, maxWeight)) {
    return { ok: false, reason: 'too_heavy' };
  }
  return { ok: true };
}

module.exports = { totalWeight, canCarry, checkTransfer };