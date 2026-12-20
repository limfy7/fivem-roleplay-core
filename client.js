let invisible = false;

RegisterCommand('invis', () => {
  invisible = !invisible;
  SetEntityVisible(PlayerPedId(), !invisible, false);
  emit('chat:addMessage', { args: [`Невидимость: ${invisible ? 'включена' : 'выключена'}`] });
}, false);

// ===== Интерфейс инвентаря =====
let invOpen = false;
let opened = false; // страница подтвердила, что окно показано

function closeInventory() {
  invOpen = false;
  SetNuiFocus(false, false);
  SendNUIMessage({ type: 'close' });
}

RegisterCommand('inventory', () => {
  if (invOpen) return closeInventory();
  emitNet('rp:inv:open'); // просим данные у сервера
}, false);

// Клавиша I по умолчанию; игрок может сменить её в настройках игры
RegisterKeyMapping('inventory', 'Открыть инвентарь', 'keyboard', 'I');

onNet('rp:inv:data', (data) => {
  invOpen = true;
  opened = false;
  SetNuiFocus(true, true);
  SendNUIMessage({ type: 'open', data });

  // Страховка: если страница не ответила за 3 с, возвращаем управление игроку
  setTimeout(() => {
    if (invOpen && !opened) {
      closeInventory();
      emit('chat:addMessage', {
        args: ['[RP]', 'Страница интерфейса не подтвердила открытие (ни ответа, ни ошибки).'],
      });
    }
  }, 3000);
});

// Сервер прислал свежую раскладку (после переноса или отказа)
onNet('rp:inv:update', (data, message) => {
  if (!invOpen) return;
  SendNUIMessage({ type: 'update', data, message: message ?? '' });
});

// Страница подтверждает, что окно показано
RegisterNuiCallbackType('opened');
on('__cfx_nui:opened', (_data, cb) => {
  opened = true;
  cb('ok');
});

// Страница просит перенести предмет: пересылаем серверу, решение за ним
RegisterNuiCallbackType('move');
on('__cfx_nui:move', (data, cb) => {
  if (invOpen && data) emitNet('rp:inv:move', data.item, data.x, data.y);
  cb('ok');
});

// Страница сообщает об ошибке: показываем её в чате
RegisterNuiCallbackType('ui_error');
on('__cfx_nui:ui_error', (data, cb) => {
  emit('chat:addMessage', { args: ['[RP][ui]', String(data?.message ?? 'неизвестная ошибка')] });
  cb('ok');
});

// Страница просит закрыться (Esc, I или крестик)
RegisterNuiCallbackType('close');
on('__cfx_nui:close', (_data, cb) => {
  invOpen = false;
  SetNuiFocus(false, false);
  cb('ok');
});

// Если ресурс остановили, обязательно отпускаем мышь
on('onResourceStop', (name) => {
  if (name === GetCurrentResourceName()) SetNuiFocus(false, false);
});