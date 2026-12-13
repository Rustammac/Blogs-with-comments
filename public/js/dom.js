/**
 * Помощники для DOM. Пользовательский текст попадает на страницу только через
 * textContent (внутри el), поэтому HTML из постов и комментариев не исполняется —
 * innerHTML в проекте не используется.
 */

/**
 * Создаёт элемент.
 * @param {string} tag
 * @param {object} [props]  Атрибуты; className, text, dataset и on* обрабатываются особо
 * @param {...(Node|string|null|false)} children
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'className') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child);
  }
  return node;
}

/** Текст, разбитый на абзацы по пустой строке; переносы внутри абзаца сохраняет CSS. */
export function paragraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => el('p', { text: part }));
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short' });

/** <time> с человекочитаемой датой и машинной ISO-датой в datetime. */
export function timeEl(iso) {
  return el('time', { datetime: iso, text: dateFormat.format(new Date(iso)) });
}

/** Русское склонение: plural(3, ['комментарий', 'комментария', 'комментариев']). */
export function plural(n, [one, few, many]) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export const commentsLabel = (n) =>
  `${n} ${plural(n, ['комментарий', 'комментария', 'комментариев'])}`;

/** ISO-дата → значение для <input type="datetime-local"> в местном времени. */
export function toLocalInputValue(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Значение datetime-local (местное время) → ISO в UTC; пустое поле → null. */
export function fromLocalInputValue(value) {
  return value ? new Date(value).toISOString() : null;
}

/** Всплывающее уведомление; исчезает само. */
export function toast(message, type = 'info') {
  const region = document.getElementById('toasts');
  const item = el('div', { className: `toast toast--${type}`, role: type === 'error' ? 'alert' : 'status', text: message });
  region.append(item);
  setTimeout(() => item.remove(), type === 'error' ? 6000 : 3500);
}
