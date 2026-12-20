function createGrid(cols, rows) {
  return Array.from({ length: rows }, () => Array(cols).fill(false));
}

// Помещается ли предмет w x h с левым верхним углом в (x, y)
function fits(grid, x, y, w, h) {
  if (x < 0 || y < 0 || y + h > grid.length || x + w > grid[0].length) return false;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (grid[y + dy][x + dx]) return false;
    }
  }
  return true;
}

function occupy(grid, x, y, w, h) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      grid[y + dy][x + dx] = true;
    }
  }
}

// Первое свободное место слева направо, сверху вниз. null, если места нет.
function findFreeSpot(grid, w, h) {
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (fits(grid, x, y, w, h)) return { x, y };
    }
  }
  return null;
}

function toPlaced(r, def, x, y) {
  return { item: r.item, label: def.label, amount: r.amount, x, y, w: def.w, h: def.h };
}

// Раскладывает стопки предметов по сетке. Что не влезло, попадает в overflow.
// Сначала ставятся предметы с сохранённой позицией (pos_x, pos_y), если она ещё корректна,
// остальные идут на первое свободное место.
function layoutItems(rows, items, cols, rowCount) {
  const grid = createGrid(cols, rowCount);
  const placed = [];
  const overflow = [];
  const pending = [];

  for (const r of rows) {
    if (!Object.hasOwn(items, r.item)) continue; // неизвестный предмет не показываем
    const def = items[r.item];
    const hasPos = Number.isInteger(r.pos_x) && Number.isInteger(r.pos_y);
    if (hasPos && fits(grid, r.pos_x, r.pos_y, def.w, def.h)) {
      occupy(grid, r.pos_x, r.pos_y, def.w, def.h);
      placed.push(toPlaced(r, def, r.pos_x, r.pos_y));
    } else {
      pending.push(r);
    }
  }

  for (const r of pending) {
    const def = items[r.item];
    const spot = findFreeSpot(grid, def.w, def.h);
    if (!spot) {
      overflow.push(r);
      continue;
    }
    occupy(grid, spot.x, spot.y, def.w, def.h);
    placed.push(toPlaced(r, def, spot.x, spot.y));
  }
  return { placed, overflow };
}

// Планирует перенос предмета itemName в клетку (x, y).
// Возвращает { ok: true, placed } с новой раскладкой или { ok: false, reason }.
function planMove(rows, items, cols, rowCount, itemName, x, y) {
  if (!Object.hasOwn(items, itemName)) return { ok: false, reason: 'unknown_item' };
  if (!Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, reason: 'bad_position' };

  const { placed } = layoutItems(rows, items, cols, rowCount);
  const moving = placed.find((p) => p.item === itemName);
  if (!moving) return { ok: false, reason: 'not_placed' };

  // Сетка без перемещаемого предмета: свою же старую клетку занимать можно
  const grid = createGrid(cols, rowCount);
  for (const p of placed) {
    if (p.item !== itemName) occupy(grid, p.x, p.y, p.w, p.h);
  }
  if (!fits(grid, x, y, moving.w, moving.h)) return { ok: false, reason: 'blocked' };

  return { ok: true, placed: placed.map((p) => (p.item === itemName ? { ...p, x, y } : p)) };
}

// Есть ли место для предмета itemName: стопка уже есть или найдётся свободное место
function hasRoomFor(rows, items, cols, rowCount, itemName) {
  if (rows.some((r) => r.item === itemName)) return true;
  const probe = [...rows, { item: itemName, amount: 1 }];
  const { overflow } = layoutItems(probe, items, cols, rowCount);
  return !overflow.some((r) => r.item === itemName);
}
module.exports = { createGrid, fits, occupy, findFreeSpot, layoutItems, planMove, hasRoomFor };