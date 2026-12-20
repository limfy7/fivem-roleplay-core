const db = exports.oxmysql;
const { ITEMS, MAX_WEIGHT, MAX_STACK, AMOUNT_MAX, GRID_COLS, GRID_ROWS, WORLD_TTL_MIN } = require('./lib/config');
const { isValidName, parseIntInRange, isKnownItem } = require('./lib/validators');
const { totalWeight, canCarry, checkTransfer } = require('./lib/inventory');
const { layoutItems, planMove, hasRoomFor } = require('./lib/grid');
const { canPickup } = require('./lib/world');

const busy = new Set(); // игроки, у которых сейчас идёт перевод денег
const lockedChars = new Set(); // персонажи, которые участвуют в операции с предметами

function say(source, text) {
  emitNet('chat:addMessage', source, { args: ['[RP]', text] });
}

function getLicense(source) {
  return GetPlayerIdentifierByType(source, 'license');
}

function findOnlineByLicense(license) {
  for (const id of getPlayers()) {
    if (getLicense(id) === license) return Number(id);
  }
  return null;
}

async function getCharacter(source) {
  const license = getLicense(source);
  if (!license) return null;
  return db.single_async(
    'SELECT id, first_name, last_name FROM characters WHERE license = ?',
    [license]
  );
}

async function getInventory(characterId) {
  const rows = await db.query_async(
    'SELECT item, amount, pos_x, pos_y FROM inventory WHERE character_id = ?',
    [characterId]
  );
  return rows ?? [];
}

const itemNames = () => Object.keys(ITEMS).join(', ');

// ===== Персонаж =====
RegisterCommand('register', async (source, args) => {
  if (source === 0) return;

  const license = getLicense(source);
  if (!license) return say(source, 'Не удалось определить ваш аккаунт.');

  const [firstName, lastName] = args;
  if (!isValidName(firstName) || !isValidName(lastName)) {
    return say(source, 'Использование: /register Имя Фамилия (только буквы, 2-20 символов)');
  }

  const existing = await db.single_async('SELECT id FROM characters WHERE license = ?', [license]);
  if (existing) return say(source, 'У вас уже есть персонаж.');

  let id = null;
  try {
    id = await db.insert_async(
      'INSERT INTO characters (license, first_name, last_name) VALUES (?, ?, ?)',
      [license, firstName, lastName]
    );
  } catch (e) {
    console.error('[register] ошибка записи:', e);
  }
  if (!id) return say(source, 'Не удалось создать персонажа.');

  say(source, `Персонаж создан: ${firstName} ${lastName} (ID ${id})`);
}, false);

RegisterCommand('char', async (source) => {
  if (source === 0) return;

  const license = getLicense(source);
  if (!license) return;

  const c = await db.single_async(
    'SELECT id, first_name, last_name, cash, bank FROM characters WHERE license = ?',
    [license]
  );
  if (!c) return say(source, 'Сначала зарегистрируйтесь: /register Имя Фамилия');

  say(source, `ID ${c.id} | ${c.first_name} ${c.last_name} | Наличные: $${c.cash} | Банк: $${c.bank}`);
}, false);

// ===== Банк =====
RegisterCommand('pay', async (source, args) => {
  if (source === 0) return;
  if (busy.has(source)) return say(source, 'Подождите, предыдущая операция ещё выполняется.');
  busy.add(source);

  try {
    const license = getLicense(source);
    if (!license) return say(source, 'Не удалось определить ваш аккаунт.');

    const targetId = parseIntInRange(args[0], 1, 4294967295);
    const amount = parseIntInRange(args[1], 1, AMOUNT_MAX);
    if (targetId === null || amount === null) {
      return say(source, `Использование: /pay ID_персонажа сумма (целое число от 1 до ${AMOUNT_MAX})`);
    }

    const me = await db.single_async(
      'SELECT id, first_name, last_name, bank FROM characters WHERE license = ?',
      [license]
    );
    if (!me) return say(source, 'Сначала зарегистрируйтесь: /register Имя Фамилия');
    if (me.id === targetId) return say(source, 'Нельзя переводить деньги самому себе.');
    if (me.bank < amount) return say(source, `Недостаточно средств в банке (у вас $${me.bank}).`);

    const target = await db.single_async(
      'SELECT id, first_name, last_name, license FROM characters WHERE id = ?',
      [targetId]
    );
    if (!target) return say(source, 'Персонаж с таким ID не найден.');

    const ok = await db.transaction_async([
      { query: 'UPDATE characters SET bank = bank - ? WHERE id = ?', values: [amount, me.id] },
      { query: 'UPDATE characters SET bank = bank + ? WHERE id = ?', values: [amount, target.id] },
      { query: 'INSERT INTO bank_log (from_id, to_id, amount) VALUES (?, ?, ?)', values: [me.id, target.id, amount] },
    ]);
    if (!ok) return say(source, 'Перевод не выполнен, деньги не списаны.');

    say(source, `Переведено $${amount}: ${target.first_name} ${target.last_name} (ID ${target.id}).`);

    const targetSrc = findOnlineByLicense(target.license);
    if (targetSrc !== null) {
      say(targetSrc, `Вам пришёл перевод $${amount} от ${me.first_name} ${me.last_name}.`);
    }
  } catch (e) {
    console.error('[pay] ошибка:', e);
    say(source, 'Ошибка сервера. Попробуйте позже.');
  } finally {
    busy.delete(source);
  }
}, false);

// ===== Инвентарь =====
RegisterCommand('inv', async (source) => {
  if (source === 0) return;

  const char = await getCharacter(source);
  if (!char) return say(source, 'Сначала зарегистрируйтесь: /register Имя Фамилия');

  const rows = await getInventory(char.id);
  if (rows.length === 0) return say(source, `Инвентарь пуст (0/${MAX_WEIGHT / 1000} кг).`);

  const list = rows.map((r) => `${ITEMS[r.item]?.label ?? r.item} x${r.amount}`).join(', ');
  say(source, `${list} | Вес: ${(totalWeight(rows, ITEMS) / 1000).toFixed(1)}/${MAX_WEIGHT / 1000} кг`);
}, false);

// Только для админов (restricted = true): работает и из консоли сервера
RegisterCommand('giveitem', async (source, args) => {
  const reply = (text) => (source === 0 ? console.log(text) : say(source, text));

  const charId = parseIntInRange(args[0], 1, 4294967295);
  const itemName = args[1];
  const amount = parseIntInRange(args[2], 1, MAX_STACK);

  if (charId === null || !isKnownItem(ITEMS, itemName) || amount === null) {
    return reply(`Использование: /giveitem ID_персонажа предмет количество (1-${MAX_STACK}). Предметы: ${itemNames()}`);
  }

  try {
    const target = await db.single_async('SELECT id FROM characters WHERE id = ?', [charId]);
    if (!target) return reply('Персонаж не найден.');

    const rows = await getInventory(charId);
    if (!canCarry(rows, ITEMS, itemName, amount, MAX_WEIGHT)) {
      return reply('Превышен лимит веса инвентаря.');
    }

    await db.insert_async(
      'INSERT INTO inventory (character_id, item, amount) VALUES (?, ?, ?) ' +
      'ON DUPLICATE KEY UPDATE amount = amount + ?',
      [charId, itemName, amount, amount]
    );
    reply(`Выдано: ${ITEMS[itemName].label} x${amount} (персонаж ${charId}).`);
  } catch (e) {
    console.error('[giveitem] ошибка:', e);
    reply('Ошибка сервера.');
  }
}, true);

// Использование предмета. Возвращает текст для игрока. Вызывается и командой, и меню интерфейса.
async function useItem(src, itemName) {
  const char = await getCharacter(src);
  if (!char) return 'Сначала зарегистрируйтесь: /register Имя Фамилия';

  // Один условный запрос: списывает 1 шт., только если она есть
  const affected = await db.update_async(
    'UPDATE inventory SET amount = amount - 1 WHERE character_id = ? AND item = ? AND amount >= 1',
    [char.id, itemName]
  );
  if (!affected) return 'У вас нет такого предмета.';

  await db.update_async(
    'DELETE FROM inventory WHERE character_id = ? AND item = ? AND amount = 0',
    [char.id, itemName]
  );
  return `Использовано: ${ITEMS[itemName].label}.`;
}

RegisterCommand('use', async (source, args) => {
  if (source === 0) return;

  const itemName = args[0];
  if (!isKnownItem(ITEMS, itemName)) {
    return say(source, `Использование: /use предмет (${itemNames()})`);
  }

  try {
    say(source, await useItem(source, itemName));
  } catch (e) {
    console.error('[use] ошибка:', e);
    say(source, 'Ошибка сервера.');
  }
}, false);

// ===== Передача предметов =====
const GIVE_ERRORS = {
  self: 'Нельзя передавать предметы самому себе.',
  unknown_item: 'Неизвестный предмет.',
  not_enough: 'У вас нет столько предметов.',
  too_heavy: 'У получателя не хватит места по весу.',
};

RegisterCommand('give', async (source, args) => {
  if (source === 0) return;

  const targetId = parseIntInRange(args[0], 1, 4294967295);
  const itemName = args[1];
  const amount = parseIntInRange(args[2], 1, MAX_STACK);
  if (targetId === null || !isKnownItem(ITEMS, itemName) || amount === null) {
    return say(source, `Использование: /give ID_персонажа предмет количество (1-${MAX_STACK}). Предметы: ${itemNames()}`);
  }

  let lockedIds = [];
  try {
    const me = await getCharacter(source);
    if (!me) return say(source, 'Сначала зарегистрируйтесь: /register Имя Фамилия');

    const target = await db.single_async(
      'SELECT id, first_name, last_name, license FROM characters WHERE id = ?',
      [targetId]
    );
    if (!target) return say(source, 'Персонаж с таким ID не найден.');

    // Проверка и захват без await между ними: два запроса не пролезут одновременно
    if (lockedChars.has(me.id) || lockedChars.has(target.id)) {
      return say(source, 'Подождите, предыдущая операция ещё выполняется.');
    }
    lockedIds = [me.id, target.id];
    lockedIds.forEach((id) => lockedChars.add(id));

    const [sourceRows, targetRows] = await Promise.all([
      getInventory(me.id),
      getInventory(target.id),
    ]);
    const check = checkTransfer({
      fromId: me.id, toId: target.id, itemName, amount,
      sourceRows, targetRows, items: ITEMS, maxWeight: MAX_WEIGHT,
    });
    if (!check.ok) return say(source, GIVE_ERRORS[check.reason]);

    // Строка получателя нужна заранее, чтобы перенос был одним запросом
    await db.insert_async(
      'INSERT IGNORE INTO inventory (character_id, item, amount) VALUES (?, ?, 0)',
      [target.id, itemName]
    );

    // Перенос одним атомарным запросом: если у отправителя не хватает, ничего не изменится
    const moved = await db.update_async(
      'UPDATE inventory AS src JOIN inventory AS dst ON dst.item = src.item ' +
      'SET src.amount = src.amount - ?, dst.amount = dst.amount + ? ' +
      'WHERE src.character_id = ? AND dst.character_id = ? AND src.item = ? AND src.amount >= ?',
      [amount, amount, me.id, target.id, itemName, amount]
    );

    // Убираем пустые строки (у отправителя после передачи всего, у получателя после неудачи)
    await db.update_async(
      'DELETE FROM inventory WHERE character_id IN (?, ?) AND item = ? AND amount = 0',
      [me.id, target.id, itemName]
    );

    if (!moved) return say(source, 'Передача не выполнена, предметы остались у вас.');

    // Журнал: если запись не удалась, передача уже выполнена, поэтому только логируем ошибку
    try {
      await db.insert_async(
        'INSERT INTO item_log (from_id, to_id, item, amount) VALUES (?, ?, ?, ?)',
        [me.id, target.id, itemName, amount]
      );
    } catch (e) {
      console.error('[give] не удалось записать в item_log:', e);
    }

    say(source, `Передано: ${ITEMS[itemName].label} x${amount} → ${target.first_name} ${target.last_name} (ID ${target.id}).`);
    console.log(`[give] персонаж ${me.id} -> ${target.id}: ${itemName} x${amount}`);

    const targetSrc = findOnlineByLicense(target.license);
    if (targetSrc !== null) {
      say(targetSrc, `Вам передали ${ITEMS[itemName].label} x${amount} от ${me.first_name} ${me.last_name}.`);
    }
  } catch (e) {
    console.error('[give] ошибка:', e);
    say(source, 'Ошибка сервера. Попробуйте позже.');
  } finally {
    lockedIds.forEach((id) => lockedChars.delete(id));
  }
}, false);

// ===== Интерфейс инвентаря =====
const MOVE_ERRORS = {
  unknown_item: 'Неизвестный предмет.',
  not_placed: 'Этого предмета нет на сетке.',
  bad_position: 'Некорректная позиция.',
  blocked: 'Сюда предмет не помещается.',
};

async function buildInventoryView(characterId) {
  const rows = await getInventory(characterId);
  const { placed, overflow } = layoutItems(rows, ITEMS, GRID_COLS, GRID_ROWS);
  return {
    cols: GRID_COLS,
    rows: GRID_ROWS,
    items: placed,
    overflow: overflow.length,
    weight: totalWeight(rows, ITEMS),
    maxWeight: MAX_WEIGHT,
  };
}

// Отправляет окну свежую раскладку и, при желании, сообщение под сеткой
async function refreshInventory(src, message) {
  const char = await getCharacter(src);
  if (!char) return;
  emitNet('rp:inv:update', src, await buildInventoryView(char.id), message ?? '');
}

// Клиент только просит открыть окно. Что показывать, решает сервер по своему источнику (source).
onNet('rp:inv:open', async () => {
  const src = source; // сохраняем сразу: после await глобальный source может измениться

  try {
    const char = await getCharacter(src);
    if (!char) return say(src, 'Сначала зарегистрируйтесь: /register Имя Фамилия');
    emitNet('rp:inv:data', src, await buildInventoryView(char.id));
  } catch (e) {
    console.error('[inventory] ошибка:', e);
    say(src, 'Ошибка сервера. Попробуйте позже.');
  }
});

// Игрок просит перенести предмет. Всё проверяет сервер, позиции из интерфейса не доверенные.
onNet('rp:inv:move', async (itemName, x, y) => {
  const src = source;
  let lockedId = null;

  try {
    const char = await getCharacter(src);
    if (!char) return;
    if (lockedChars.has(char.id)) return; // идёт другая операция с этим инвентарём
    lockedId = char.id;
    lockedChars.add(lockedId);

    const rows = await getInventory(char.id);
    const plan = planMove(rows, ITEMS, GRID_COLS, GRID_ROWS, itemName, x, y);

    if (!plan.ok) {
      // Отказ: возвращаем окну актуальную раскладку, предмет «отскочит» на место
      return emitNet('rp:inv:update', src, await buildInventoryView(char.id),
        MOVE_ERRORS[plan.reason] ?? 'Нельзя положить сюда.');
    }

    // Сохраняем позиции всех предметов одной транзакцией
    const ok = await db.transaction_async(plan.placed.map((p) => ({
      query: 'UPDATE inventory SET pos_x = ?, pos_y = ? WHERE character_id = ? AND item = ?',
      values: [p.x, p.y, char.id, p.item],
    })));
    if (!ok) {
      return emitNet('rp:inv:update', src, await buildInventoryView(char.id), 'Не удалось сохранить позицию.');
    }

    emitNet('rp:inv:update', src, await buildInventoryView(char.id));
  } catch (e) {
    console.error('[inventory] ошибка переноса:', e);
  } finally {
    if (lockedId !== null) lockedChars.delete(lockedId);
  }
});

// Пункт меню «Использовать»
onNet('rp:inv:use', async (itemName) => {
  const src = source;
  try {
    if (!isKnownItem(ITEMS, itemName)) return;
    const message = await useItem(src, itemName);
    await refreshInventory(src, message);
  } catch (e) {
    console.error('[inventory] ошибка использования:', e);
  }
});

// Пункты меню «Выбросить 1» и «Выбросить всё»
onNet('rp:inv:drop', async (itemName, amount) => {
  const src = source;
  try {
    const n = parseIntInRange(amount, 1, AMOUNT_MAX);
    if (!isKnownItem(ITEMS, itemName) || n === null) return;
    const message = await dropItem(src, itemName, n);
    await refreshInventory(src, message);
  } catch (e) {
    console.error('[inventory] ошибка выброса:', e);
  }
});

// ===== Предметы в мире =====
const worldItems = new Map(); // id -> { id, item, label, amount, x, y, z }
const lockedWorld = new Set(); // предметы, которые прямо сейчас поднимают или удаляют

function toWorldView(row) {
  return {
    id: row.id, item: row.item, label: ITEMS[row.item]?.label ?? row.item,
    amount: row.amount, x: row.x, y: row.y, z: row.z,
  };
}

// Позицию игрока определяет сервер, клиенту в этом не доверяем
function getPlayerPos(src) {
  const ped = GetPlayerPed(src);
  if (!ped || ped === 0) return null;
  const [x, y, z] = GetEntityCoords(ped);
  return { x, y, z };
}

async function loadWorldItems() {
  const rows = await db.query_async('SELECT id, item, amount, x, y, z FROM world_items');
  for (const r of rows ?? []) {
    if (Object.hasOwn(ITEMS, r.item)) worldItems.set(r.id, toWorldView(r));
  }
  console.log(`[world] загружено предметов в мире: ${worldItems.size}`);
}
loadWorldItems().catch((e) => console.error('[world] не удалось загрузить предметы:', e));

// Клиент при входе просит текущий список предметов
onNet('rp:world:request', () => {
  emitNet('rp:world:sync', source, [...worldItems.values()]);
});

// Возвращает текст для игрока. Используется и командой /drop, и меню интерфейса.
async function dropItem(src, itemName, amount) {
  const char = await getCharacter(src);
  if (!char) return 'Сначала зарегистрируйтесь: /register Имя Фамилия';
  if (lockedChars.has(char.id)) return 'Подождите, предыдущая операция ещё выполняется.';

  lockedChars.add(char.id);
  try {
    const pos = getPlayerPos(src);
    if (!pos) return 'Не удалось определить вашу позицию.';

    const rows = await getInventory(char.id);
    const have = rows.find((r) => r.item === itemName)?.amount ?? 0;
    if (have < amount) return 'У вас нет столько предметов.';

    // Списание и появление предмета в мире: либо оба действия, либо ни одного.
    // Если предмета вдруг не хватит, вычитание из UNSIGNED-колонки даст ошибку и транзакция откатится.
    const ok = await db.transaction_async([
      {
        query: 'UPDATE inventory SET amount = amount - ? WHERE character_id = ? AND item = ?',
        values: [amount, char.id, itemName],
      },
      {
        query: 'INSERT INTO world_items (item, amount, x, y, z, dropped_by) VALUES (?, ?, ?, ?, ?, ?)',
        values: [itemName, amount, pos.x, pos.y, pos.z - 0.95, char.id],
      },
    ]);
    if (!ok) return 'Не удалось выбросить предмет.';

    await db.update_async(
      'DELETE FROM inventory WHERE character_id = ? AND item = ? AND amount = 0',
      [char.id, itemName]
    );

    // Узнаём id нового предмета: персонаж заблокирован, поэтому последняя его запись и есть наша
    const row = await db.single_async(
      'SELECT id, item, amount, x, y, z FROM world_items WHERE dropped_by = ? ORDER BY id DESC LIMIT 1',
      [char.id]
    );
    if (row) {
      const view = toWorldView(row);
      worldItems.set(view.id, view);
      emitNet('rp:world:add', -1, view);
    }

    console.log(`[drop] персонаж ${char.id}: ${itemName} x${amount}`);
    return `Выброшено: ${ITEMS[itemName].label} x${amount}.`;
  } finally {
    lockedChars.delete(char.id);
  }
}

RegisterCommand('drop', async (source, args) => {
  if (source === 0) return;

  const itemName = args[0];
  const amount = parseIntInRange(args[1] ?? '1', 1, MAX_STACK);
  if (!isKnownItem(ITEMS, itemName) || amount === null) {
    return say(source, `Использование: /drop предмет [количество] (1-${MAX_STACK}). Предметы: ${itemNames()}`);
  }

  try {
    say(source, await dropItem(source, itemName, amount));
  } catch (e) {
    console.error('[drop] ошибка:', e);
    say(source, 'Ошибка сервера. Попробуйте позже.');
  }
}, false);

// Игрок нажал E рядом с предметом
onNet('rp:world:pickup', async (worldId) => {
  const src = source;
  const id = parseIntInRange(worldId, 1, 4294967295);
  if (id === null) return;

  // Блокируем предмет сразу, без await между проверкой и захватом: два игрока одновременно не пройдут
  if (lockedWorld.has(id)) return;
  lockedWorld.add(id);
  let lockedCharId = null;

  try {
    const w = worldItems.get(id);
    if (!w) return say(src, 'Этот предмет уже кто-то поднял.');

    const char = await getCharacter(src);
    if (!char) return;
    if (lockedChars.has(char.id)) return;
    lockedCharId = char.id;
    lockedChars.add(lockedCharId);

    if (!canPickup(getPlayerPos(src), w)) return say(src, 'Вы слишком далеко от предмета.');

    const rows = await getInventory(char.id);
    if (!canCarry(rows, ITEMS, w.item, w.amount, MAX_WEIGHT)) return say(src, 'Слишком тяжело: не хватает места по весу.');
    if (!hasRoomFor(rows, ITEMS, GRID_COLS, GRID_ROWS, w.item)) return say(src, 'В инвентаре нет свободных клеток.');

    // Предмет попадает в инвентарь и исчезает из мира одной транзакцией
    const ok = await db.transaction_async([
      {
        query: 'INSERT INTO inventory (character_id, item, amount) VALUES (?, ?, ?) ' +
               'ON DUPLICATE KEY UPDATE amount = amount + ?',
        values: [char.id, w.item, w.amount, w.amount],
      },
      { query: 'DELETE FROM world_items WHERE id = ?', values: [id] },
    ]);
    if (!ok) return say(src, 'Не удалось поднять предмет.');

    worldItems.delete(id);
    emitNet('rp:world:remove', -1, id);
    console.log(`[pickup] персонаж ${char.id}: ${w.item} x${w.amount}`);
    say(src, `Подобрано: ${w.label} x${w.amount}.`);
  } catch (e) {
    console.error('[pickup] ошибка:', e);
    say(src, 'Ошибка сервера. Попробуйте позже.');
  } finally {
    lockedWorld.delete(id);
    if (lockedCharId !== null) lockedChars.delete(lockedCharId);
  }
});

// Раз в 5 минут убираем предметы, пролежавшие дольше WORLD_TTL_MIN минут
setInterval(async () => {
  try {
    const expired = await db.query_async(
      'SELECT id FROM world_items WHERE created_at < NOW() - INTERVAL ? MINUTE',
      [WORLD_TTL_MIN]
    );
    for (const { id } of expired ?? []) {
      if (lockedWorld.has(id)) continue; // его как раз поднимают
      lockedWorld.add(id);
      try {
        await db.update_async('DELETE FROM world_items WHERE id = ?', [id]);
        worldItems.delete(id);
        emitNet('rp:world:remove', -1, id);
      } finally {
        lockedWorld.delete(id);
      }
    }
  } catch (e) {
    console.error('[world] ошибка очистки:', e);
  }
}, 5 * 60 * 1000);

console.log('[fivem-roleplay-core] ресурс запущен');