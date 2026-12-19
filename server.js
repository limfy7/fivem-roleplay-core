const db = exports.oxmysql;
const { ITEMS, MAX_WEIGHT, MAX_STACK, AMOUNT_MAX } = require('./lib/config');
const { isValidName, parseIntInRange, isKnownItem } = require('./lib/validators');
const { totalWeight, canCarry } = require('./lib/inventory');

const busy = new Set(); // игроки, у которых сейчас идёт перевод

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
    'SELECT item, amount FROM inventory WHERE character_id = ?',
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

RegisterCommand('use', async (source, args) => {
  if (source === 0) return;

  const itemName = args[0];
  if (!isKnownItem(ITEMS, itemName)) {
    return say(source, `Использование: /use предмет (${itemNames()})`);
  }

  try {
    const char = await getCharacter(source);
    if (!char) return say(source, 'Сначала зарегистрируйтесь: /register Имя Фамилия');

    // Один условный запрос: списывает 1 шт., только если она есть
    const affected = await db.update_async(
      'UPDATE inventory SET amount = amount - 1 WHERE character_id = ? AND item = ? AND amount >= 1',
      [char.id, itemName]
    );
    if (!affected) return say(source, 'У вас нет такого предмета.');

    await db.update_async(
      'DELETE FROM inventory WHERE character_id = ? AND item = ? AND amount = 0',
      [char.id, itemName]
    );
    say(source, `Использовано: ${ITEMS[itemName].label}.`);
  } catch (e) {
    console.error('[use] ошибка:', e);
    say(source, 'Ошибка сервера.');
  }
}, false);

console.log('[fivem-roleplay-core] ресурс запущен');