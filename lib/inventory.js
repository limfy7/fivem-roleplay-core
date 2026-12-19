function totalWeight(rows, items) {
  return rows.reduce((sum, r) => sum + (items[r.item]?.weight ?? 0) * r.amount, 0);
}

function canCarry(rows, items, itemName, amount, maxWeight) {
  return totalWeight(rows, items) + items[itemName].weight * amount <= maxWeight;
}

// Проверка передачи предмета. Возвращает { ok: true } или { ok: false, reason }.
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