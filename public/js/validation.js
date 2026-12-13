/**
 * Правила валидации постов и комментариев.
 *
 * Модуль общий для клиента и сервера: браузер импортирует его как ES-модуль,
 * сервер — из той же папки. Так правила описаны в одном месте и не расходятся.
 * В модуле нет обращений к DOM и к Node.js API.
 */

export const LIMITS = Object.freeze({
  TITLE_MAX: 200,
  CONTENT_MAX: 20000,
  AUTHOR_MAX: 100,
  COMMENT_MAX: 2000,
});

/** Приводит значение к строке без пробелов по краям; не-строки дают пустую строку. */
function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** Проверяет обязательную строку и её длину. Возвращает текст ошибки или null. */
function checkText(value, label, max) {
  if (value.length === 0) return `Поле «${label}» не может быть пустым`;
  if (value.length > max) return `Поле «${label}» длиннее ${max} символов`;
  return null;
}

/**
 * Проверяет данные поста.
 * @param {object} input  {title, content, published_at?}
 * @returns {{value: {title: string, content: string, published_at: string|null}, errors: Record<string, string>}}
 *   published_at в value — ISO-строка в UTC или null, если дата не передана.
 */
export function validatePost(input = {}) {
  const errors = {};
  const title = clean(input.title);
  const content = clean(input.content);

  const titleError = checkText(title, 'Заголовок', LIMITS.TITLE_MAX);
  if (titleError) errors.title = titleError;

  const contentError = checkText(content, 'Текст', LIMITS.CONTENT_MAX);
  if (contentError) errors.content = contentError;

  let publishedAt = null;
  const rawDate = input.published_at;
  if (rawDate !== undefined && rawDate !== null && rawDate !== '') {
    const time = typeof rawDate === 'string' ? Date.parse(rawDate) : NaN;
    if (Number.isNaN(time)) {
      errors.published_at = 'Некорректная дата публикации';
    } else {
      publishedAt = new Date(time).toISOString();
    }
  }

  return { value: { title, content, published_at: publishedAt }, errors };
}

/**
 * Проверяет данные комментария. Комментарий из одних пробелов считается пустым.
 * @param {object} input  {author, text}
 */
export function validateComment(input = {}) {
  const errors = {};
  const author = clean(input.author);
  const text = clean(input.text);

  const authorError = checkText(author, 'Имя', LIMITS.AUTHOR_MAX);
  if (authorError) errors.author = authorError;

  const textError = checkText(text, 'Комментарий', LIMITS.COMMENT_MAX);
  if (textError) errors.text = textError;

  return { value: { author, text }, errors };
}

/** true, если в объекте ошибок нет ни одного поля. */
export function isValid(errors) {
  return Object.keys(errors).length === 0;
}
