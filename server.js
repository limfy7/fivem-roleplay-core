const db = exports.oxmysql;

const NAME_RE = /^[A-Za-zА-Яа-яЁё]{2,20}$/;
const AMOUNT_MAX = 1000000;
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

RegisterCommand('register', async (source, args) => {
  if (source === 0) return;

  const license = getLicense(source);
  if (!license) return say(source, 'Не удалось определить ваш аккаунт.');

  const [firstName, lastName] = args;
  if (!NAME_RE.test(firstName ?? '') || !NAME_RE.test(lastName ?? '')) {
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

RegisterCommand('pay', async (source, args) => {
  if (source === 0) return;
  if (busy.has(source)) return say(source, 'Подождите, предыдущая операция ещё выполняется.');
  busy.add(source);

  try {
    const license = getLicense(source);
    if (!license) return say(source, 'Не удалось определить ваш аккаунт.');

    const targetId = Number(args[0]);
    const amount = Number(args[1]);
    if (!Number.isInteger(targetId) || targetId <= 0 ||
        !Number.isInteger(amount) || amount <= 0 || amount > AMOUNT_MAX) {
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

console.log('[fivem-roleplay-core] ресурс запущен');