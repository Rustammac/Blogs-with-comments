import { badRequest } from './errors.js';
import { SORT_ORDERS, DEFAULT_SORT } from './db/repository.js';

export const PAGE_SIZE_DEFAULT = 5;
export const PAGE_SIZE_MAX = 50;

/** Целое число ≥ min из строки; null, если это не так. */
function toInt(raw, min) {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min ? n : null;
}

/** Идентификатор из пути (/api/posts/:id). Бросает 400 для «abc», «0», «-1», «1.5». */
export function parseId(raw, name = 'id') {
  const id = toInt(raw, 1);
  if (id === null) throw badRequest(`Параметр ${name} должен быть целым положительным числом`);
  return id;
}

/** Параметры ленты ?page=&limit=&sort= со значениями по умолчанию. */
export function parseListQuery(query) {
  const page = query.page === undefined ? 1 : toInt(query.page, 1);
  if (page === null) throw badRequest('Параметр page должен быть целым числом ≥ 1');

  const limit = query.limit === undefined ? PAGE_SIZE_DEFAULT : toInt(query.limit, 1);
  if (limit === null || limit > PAGE_SIZE_MAX) {
    throw badRequest(`Параметр limit должен быть целым числом от 1 до ${PAGE_SIZE_MAX}`);
  }

  const sort = query.sort ?? DEFAULT_SORT;
  if (!Object.hasOwn(SORT_ORDERS, sort)) {
    throw badRequest(`Параметр sort может быть только: ${Object.keys(SORT_ORDERS).join(', ')}`);
  }

  return { page, limit, sort };
}
