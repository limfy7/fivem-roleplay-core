/** @typedef {import('./types').ItemMap} ItemMap */
/** @typedef {import('./types').ItemDef} ItemDef */
/** @typedef {import('./types').InventoryRow} InventoryRow */
/** @typedef {import('./types').PlacedItem} PlacedItem */
/** @typedef {import('./types').Grid} Grid */
/** @typedef {import('./types').MoveError} MoveError */

/**
 * Пустая сетка cols x rows.
 * @param {number} cols
 * @param {number} rows
 * @returns {Grid}
 */
function createGrid(cols, rows) {
  return Array.from({ length: rows }, () => Array(cols).fill(false));
}

/**
 * Помещается ли предмет w x h с левым верхним углом в (x, y).
 * @param {Grid} grid
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {boolean}
 */
function fits(grid, x, y, w, h) {
  if (x < 0 || y < 0 || y + h > grid.length || x + w > grid[0].length) return false;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (grid[y + dy][x + dx]) return false;
    }
  }
  return true;
}

/**
 * Помечает клетки как занятые.
 * @param {Grid} grid
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {void}
 */
function occupy(grid, x, y, w, h) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      grid[y + dy][x + dx] = true;
    }
  }
}

/**
 * Первое свободное место слева направо, сверху вниз.
 * @param {Grid} grid
 * @param {number} w
 * @param {number} h
 * @returns {{ x: number, y: number } | null} null, если места нет
 */
function findFreeSpot(grid, w, h) {
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      if (fits(grid, x, y, w, h)) return { x, y };
    }
  }
  return null;
}

/**
 * @param {InventoryRow} r
 * @param {ItemDef} def
 * @param {number} x
 * @param {number} y
 * @returns {PlacedItem}
 */
function toPlaced(r, def, x, y) {
  return { item: r.item, label: def.label, amount: r.amount, x, y, w: def.w, h: def.h };
}

/**
 * Раскладывает стопки предметов по сетке. Что не влезло, попадает в overflow.
 * Сначала ставятся предметы с сохранённой позицией (pos_x, pos_y), если она ещё корректна,
 * остальные идут на первое свободное место.
 * @param {InventoryRow[]} rows
 * @param {ItemMap} items
 * @param {number} cols
 * @param {number} rowCount
 * @returns {{ placed: PlacedItem[], overflow: InventoryRow[] }}
 */
function layoutItems(rows, items, cols, rowCount) {
  const grid = createGrid(cols, rowCount);
  /** @type {PlacedItem[]} */
  const placed = [];
  /** @type {InventoryRow[]} */
  const overflow = [];
  /** @type {InventoryRow[]} */
  const pending = [];

  for (const r of rows) {
    if (!Object.hasOwn(items, r.item)) continue; // неизвестный предмет не показываем
    const def = items[r.item];
    const px = r.pos_x;
    const py = r.pos_y;
    if (typeof px === 'number' && Number.isInteger(px) &&
        typeof py === 'number' && Number.isInteger(py) &&
        fits(grid, px, py, def.w, def.h)) {
      occupy(grid, px, py, def.w, def.h);
      placed.push(toPlaced(r, def, px, py));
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

/**
 * Планирует перенос предмета itemName в клетку (x, y).
 * @param {InventoryRow[]} rows
 * @param {ItemMap} items
 * @param {number} cols
 * @param {number} rowCount
 * @param {string} itemName
 * @param {unknown} x Координата из интерфейса (не доверяем, проверяем)
 * @param {unknown} y
 * @returns {{ ok: true, placed: PlacedItem[] } | { ok: false, reason: MoveError }}
 */
function planMove(rows, items, cols, rowCount, itemName, x, y) {
  if (!Object.hasOwn(items, itemName)) return { ok: false, reason: 'unknown_item' };
  if (typeof x !== 'number' || typeof y !== 'number' ||
      !Number.isInteger(x) || !Number.isInteger(y)) {
    return { ok: false, reason: 'bad_position' };
  }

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

/**
 * Есть ли место для предмета itemName: стопка уже есть или найдётся свободное место.
 * @param {InventoryRow[]} rows
 * @param {ItemMap} items
 * @param {number} cols
 * @param {number} rowCount
 * @param {string} itemName
 * @returns {boolean}
 */
function hasRoomFor(rows, items, cols, rowCount, itemName) {
  if (rows.some((r) => r.item === itemName)) return true;
  const probe = [...rows, { item: itemName, amount: 1 }];
  const { overflow } = layoutItems(probe, items, cols, rowCount);
  return !overflow.some((r) => r.item === itemName);
}

module.exports = { createGrid, fits, occupy, findFreeSpot, layoutItems, planMove, hasRoomFor };