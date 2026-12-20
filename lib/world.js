const PICKUP_RANGE = 2.5; // метры, проверяется на сервере

function isValidPos(p) {
  return Boolean(p) && [p.x, p.y, p.z].every((n) => typeof n === 'number' && Number.isFinite(n));
}

function distance3d(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// Можно ли игроку в точке playerPos поднять предмет, лежащий в itemPos
function canPickup(playerPos, itemPos, range = PICKUP_RANGE) {
  if (!isValidPos(playerPos) || !isValidPos(itemPos)) return false;
  return distance3d(playerPos, itemPos) <= range;
}

module.exports = { PICKUP_RANGE, isValidPos, distance3d, canPickup };