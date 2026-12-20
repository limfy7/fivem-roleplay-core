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

// Сервер прислал свежую раскладку (после переноса, использования, выброса или отказа)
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

// Пункт меню «Использовать»
RegisterNuiCallbackType('use');
on('__cfx_nui:use', (data, cb) => {
  if (invOpen && data) emitNet('rp:inv:use', data.item);
  cb('ok');
});

// Пункты меню «Выбросить 1» и «Выбросить всё»
RegisterNuiCallbackType('drop');
on('__cfx_nui:drop', (data, cb) => {
  if (invOpen && data) emitNet('rp:inv:drop', data.item, data.amount);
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

// ===== Предметы в мире =====
const PICKUP_RANGE = 2.0; // чуть строже серверных 2.5, чтобы подсказка не врала
const SEE_RANGE = 25.0;
let worldItems = [];
let nearby = [];
let lastPickup = 0;

on('onClientResourceStart', (name) => {
  if (name === GetCurrentResourceName()) emitNet('rp:world:request');
});

onNet('rp:world:sync', (list) => { worldItems = Array.isArray(list) ? list : []; });
onNet('rp:world:add', (w) => {
  if (!worldItems.some((x) => x.id === w.id)) worldItems.push(w);
});
onNet('rp:world:remove', (id) => { worldItems = worldItems.filter((w) => w.id !== id); });

const dist3 = (ax, ay, az, bx, by, bz) => Math.hypot(ax - bx, ay - by, az - bz);

function showHelp(text) {
  BeginTextCommandDisplayHelp('STRING');
  AddTextComponentSubstringPlayerName(text);
  EndTextCommandDisplayHelp(0, false, true, -1);
}

// Раз в полсекунды выбираем предметы поблизости, чтобы не считать расстояния каждый кадр для всех
setInterval(() => {
  const [px, py, pz] = GetEntityCoords(PlayerPedId(), true);
  nearby = worldItems.filter((w) => dist3(px, py, pz, w.x, w.y, w.z) <= SEE_RANGE);
}, 500);

setTick(() => {
  if (nearby.length === 0 || invOpen) return;

  const [px, py, pz] = GetEntityCoords(PlayerPedId(), true);
  let closest = null;
  let best = Infinity;

  for (const w of nearby) {
    DrawMarker(2, w.x, w.y, w.z + 0.6, 0.0, 0.0, 0.0, 180.0, 0.0, 0.0,
      0.25, 0.25, 0.25, 255, 200, 40, 180, true, true, 2, false, null, null, false);
    const d = dist3(px, py, pz, w.x, w.y, w.z);
    if (d < best) { best = d; closest = w; }
  }

  if (closest && best <= PICKUP_RANGE) {
    showHelp(`Нажмите ~INPUT_PICKUP~, чтобы поднять: ${closest.label} x${closest.amount}`);
    if (IsControlJustReleased(0, 38) && Date.now() - lastPickup > 500) {
      lastPickup = Date.now();
      emitNet('rp:world:pickup', closest.id); // решение за сервером
    }
  }
});