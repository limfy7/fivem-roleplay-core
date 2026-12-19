function totalWeight(rows, items) {
  return rows.reduce((sum, r) => sum + (items[r.item]?.weight ?? 0) * r.amount, 0);
}

function canCarry(rows, items, itemName, amount, maxWeight) {
  return totalWeight(rows, items) + items[itemName].weight * amount <= maxWeight;
}

module.exports = { totalWeight, canCarry };