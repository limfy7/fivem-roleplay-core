const CELL = 56; // должно совпадать с --cell в style.css
const GAP = 2;   // и с --gap
const STEP = CELL + GAP;

const app = document.getElementById('app');
const gridEl = document.getElementById('grid');
const statusEl = document.getElementById('status');

let currentData = null;
let previewEl = null;
let drag = null; // { el, it, grabX, grabY, target }

function post(name, payload = {}) {
  return fetch(`https://${GetParentResourceName()}/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

// Любую ошибку страницы отправляем в игровой чат, чтобы увидеть причину
function reportError(message) {
  try {
    post('ui_error', { message: String(message).slice(0, 200) });
  } catch (e) { /* если и это не удалось, ничего не поделать */ }
}

window.addEventListener('error', (e) => {
  reportError(`${e.message} (${e.filename}:${e.lineno})`);
});

function setStatus(text) {
  statusEl.textContent = text || '';
}

// Только подсказка для игрока: окончательно решает сервер
function canDrop(x, y, it) {
  if (x < 0 || y < 0 || x + it.w > currentData.cols || y + it.h > currentData.rows) return false;
  return !currentData.items.some((o) =>
    o.item !== it.item &&
    x < o.x + o.w && x + it.w > o.x &&
    y < o.y + o.h && y + it.h > o.y);
}

function showPreview(x, y, it, ok) {
  previewEl.style.display = 'block';
  previewEl.className = `preview ${ok ? 'ok' : 'bad'}`;
  previewEl.style.left = `${x * STEP}px`;
  previewEl.style.top = `${y * STEP}px`;
  previewEl.style.width = `${it.w * CELL + (it.w - 1) * GAP}px`;
  previewEl.style.height = `${it.h * CELL + (it.h - 1) * GAP}px`;
}

function hidePreview() {
  if (previewEl) previewEl.style.display = 'none';
}

function placeEl(el, it, x, y) {
  el.style.left = `${x * STEP}px`;
  el.style.top = `${y * STEP}px`;
}

function startDrag(e, el, it) {
  if (e.button !== 0) return;
  const rect = gridEl.getBoundingClientRect();
  drag = {
    el, it,
    grabX: e.clientX - rect.left - el.offsetLeft,
    grabY: e.clientY - rect.top - el.offsetTop,
    target: null,
  };
  el.classList.add('dragging');
  setStatus('');
  e.preventDefault();
}

window.addEventListener('mousemove', (e) => {
  if (!drag) return;
  const rect = gridEl.getBoundingClientRect();
  const left = e.clientX - rect.left - drag.grabX;
  const top = e.clientY - rect.top - drag.grabY;
  drag.el.style.left = `${left}px`;
  drag.el.style.top = `${top}px`;

  const x = Math.round(left / STEP);
  const y = Math.round(top / STEP);
  drag.target = { x, y };
  showPreview(x, y, drag.it, canDrop(x, y, drag.it));
});

window.addEventListener('mouseup', () => {
  if (!drag) return;
  const { el, it, target } = drag;
  drag = null;
  hidePreview();
  el.classList.remove('dragging');

  const changed = target && (target.x !== it.x || target.y !== it.y);
  if (changed && canDrop(target.x, target.y, it)) {
    placeEl(el, it, target.x, target.y);  // сразу показываем новое место
    post('move', { item: it.item, x: target.x, y: target.y }); // сервер подтвердит или вернёт обратно
  } else {
    placeEl(el, it, it.x, it.y);          // возвращаем на старое место
    if (changed) setStatus('Сюда предмет не помещается.');
  }
});

function render(data, message) {
  drag = null;
  currentData = data;
  gridEl.innerHTML = '';
  gridEl.style.gridTemplateColumns = `repeat(${data.cols}, ${CELL}px)`;

  for (let i = 0; i < data.cols * data.rows; i++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    gridEl.appendChild(cell);
  }

  for (const it of data.items) {
    const el = document.createElement('div');
    el.className = 'item';
    placeEl(el, it, it.x, it.y);
    el.style.width = `${it.w * CELL + (it.w - 1) * GAP}px`;
    el.style.height = `${it.h * CELL + (it.h - 1) * GAP}px`;

    // textContent, а не innerHTML: текст предмета никогда не превратится в HTML-код
    const name = document.createElement('span');
    name.textContent = it.label;
    const amount = document.createElement('span');
    amount.className = 'amount';
    amount.textContent = `x${it.amount}`;

    el.append(name, amount);
    el.addEventListener('mousedown', (e) => startDrag(e, el, it));
    gridEl.appendChild(el);
  }

  previewEl = document.createElement('div');
  previewEl.className = 'preview';
  gridEl.appendChild(previewEl);

  document.getElementById('weight').textContent =
    `Вес: ${(data.weight / 1000).toFixed(1)} / ${data.maxWeight / 1000} кг`;
  document.getElementById('overflow').textContent =
    data.overflow > 0 ? `Не поместилось: ${data.overflow}` : '';
  setStatus(message);
}

function requestClose() {
  drag = null;
  app.classList.add('hidden');
  post('close');
}

window.addEventListener('message', (event) => {
  const msg = event.data;
  if (msg.type === 'open') {
    try {
      render(msg.data, '');
      app.classList.remove('hidden');
      post('opened'); // подтверждаем клиенту: окно показано
    } catch (err) {
      reportError(`render: ${err.message}`);
      requestClose(); // не оставляем игрока без управления
    }
  } else if (msg.type === 'update') {
    try {
      render(msg.data, msg.message);
    } catch (err) {
      reportError(`update: ${err.message}`);
    }
  } else if (msg.type === 'close') {
    drag = null;
    app.classList.add('hidden');
  }
});

document.getElementById('close').addEventListener('click', requestClose);

// e.code, а не e.key: «I» работает и на русской раскладке
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyI') requestClose();
});