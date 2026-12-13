/**
 * Клиент REST API. Единственное место, где вызывается fetch: здесь же ответы
 * с ошибками (400/404/500) и сбои сети превращаются в ApiError с понятным текстом.
 */

export class ApiError extends Error {
  /**
   * @param {number} status   HTTP-статус; 0 — сервер недоступен
   * @param {string} message  Текст для пользователя
   * @param {Record<string, string>} [details]  Ошибки по полям формы (для 400)
   */
  constructor(status, message, details = {}) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Запасные сообщения, если сервер не прислал своё. */
const FALLBACK_MESSAGES = {
  400: 'Запрос содержит ошибки',
  404: 'Запись не найдена',
  500: 'Ошибка на сервере. Попробуйте позже.',
};

async function request(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Нет связи с сервером. Проверьте, что он запущен.');
  }

  if (response.status === 204) return null;

  // Тело может оказаться не-JSON (например, страница ошибки прокси)
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message = data?.error ?? FALLBACK_MESSAGES[response.status] ?? `Ошибка ${response.status}`;
    throw new ApiError(response.status, message, data?.details);
  }
  return data;
}

const json = (method, body) => ({ method, body });

export const api = {
  listPosts: ({ page, limit, sort }) =>
    request(`/posts?${new URLSearchParams({ page, limit, sort })}`),
  getPost: (id) => request(`/posts/${id}`),
  createPost: (data) => request('/posts', json('POST', data)),
  updatePost: (id, data) => request(`/posts/${id}`, json('PUT', data)),
  deletePost: (id) => request(`/posts/${id}`, json('DELETE')),

  listComments: (postId) => request(`/posts/${postId}/comments`),
  addComment: (postId, data) => request(`/posts/${postId}/comments`, json('POST', data)),
  deleteComment: (id) => request(`/comments/${id}`, json('DELETE')),
};
