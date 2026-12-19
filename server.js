const db = exports.oxmysql;

const NAME_RE = /^[A-Za-zА-Яа-яЁё]{2,20}$/;

function say(source, text) {
  emitNet('chat:addMessage', source, { args: ['[RP]', text] });
}

function getLicense(source) {
  return GetPlayerIdentifierByType(source, 'license');
}

RegisterCommand('register', async (source, args) => {
  if (source === 0) return; // только для игроков, не для консоли сервера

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
    'SELECT first_name, last_name, cash, bank FROM characters WHERE license = ?',
    [license]
  );
  if (!c) return say(source, 'Сначала зарегистрируйтесь: /register Имя Фамилия');

  say(source, `${c.first_name} ${c.last_name} | Наличные: $${c.cash} | Банк: $${c.bank}`);
}, false);

console.log('[fivem-roleplay-core] ресурс запущен');