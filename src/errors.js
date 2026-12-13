/** Ошибка с HTTP-статусом: бросается из обработчиков и превращается в JSON-ответ. */
export class HttpError extends Error {
  /**
   * @param {number} status   HTTP-статус (400, 404, …)
   * @param {string} message  Понятное пользователю сообщение
   * @param {Record<string, string>} [details]  Ошибки по полям формы
   */
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, message, details);
export const notFound = (message) => new HttpError(404, message);

/** 404 для неизвестных адресов API. */
export function apiNotFound(req, res) {
  res.status(404).json({ error: `Адрес ${req.method} ${req.originalUrl} не найден` });
}

/**
 * Последний middleware: единый формат ошибок {error, details?}.
 * Внутренние ошибки логируются, а клиенту уходит общее сообщение без подробностей.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  // Ошибки express.json(): битый JSON или слишком большое тело запроса
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Тело запроса не является корректным JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Слишком большой запрос' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Внутренняя ошибка сервера. Попробуйте позже.' });
}
