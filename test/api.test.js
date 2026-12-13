// Интеграционные тесты REST API: настоящее приложение на SQLite в памяти.
// Запуск: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/database.js';
import { createApp } from '../src/app.js';
import { LIMITS } from '../public/js/validation.js';

let server;
let baseUrl;

before(async () => {
  const app = createApp(openDatabase(':memory:'));
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(() => new Promise((resolve) => server.close(resolve)));

async function call(method, path, body) {
  const res = await fetch(baseUrl + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const data = res.status === 204 ? null : await res.json();
  return { status: res.status, data };
}

const createPost = (overrides = {}) =>
  call('POST', '/posts', { title: 'Заголовок', content: 'Текст поста', ...overrides });

test('CRUD поста: создание, чтение, изменение, удаление', async () => {
  const created = await createPost({ title: '  Первый пост  ' });
  assert.equal(created.status, 201);
  assert.equal(created.data.title, 'Первый пост', 'пробелы по краям обрезаются');
  assert.equal(created.data.comments_count, 0);
  assert.match(created.data.published_at, /^\d{4}-\d{2}-\d{2}T/);

  const { id } = created.data;
  assert.equal((await call('GET', `/posts/${id}`)).data.content, 'Текст поста');

  const updated = await call('PUT', `/posts/${id}`, { title: 'Новый', content: 'Новый текст' });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.title, 'Новый');
  assert.equal(updated.data.published_at, created.data.published_at, 'без даты в запросе дата не меняется');

  assert.equal((await call('DELETE', `/posts/${id}`)).status, 204);
  assert.equal((await call('GET', `/posts/${id}`)).status, 404);
});

test('валидация поста: 400 с ошибками по полям', async () => {
  const empty = await createPost({ title: '   ', content: '' });
  assert.equal(empty.status, 400);
  assert.ok(empty.data.details.title);
  assert.ok(empty.data.details.content);

  const badDate = await createPost({ published_at: 'вчера' });
  assert.equal(badDate.status, 400);
  assert.ok(badDate.data.details.published_at);

  const wrongType = await createPost({ title: 123 });
  assert.equal(wrongType.status, 400, 'не-строка вместо заголовка отклоняется');
});

test('граничные значения длины заголовка', async () => {
  assert.equal((await createPost({ title: 'x'.repeat(LIMITS.TITLE_MAX) })).status, 201);
  assert.equal((await createPost({ title: 'x'.repeat(LIMITS.TITLE_MAX + 1) })).status, 400);
  assert.equal((await createPost({ title: 'x' })).status, 201);
});

test('битый JSON и неверные идентификаторы', async () => {
  const broken = await call('POST', '/posts', '{"title": ');
  assert.equal(broken.status, 400);
  assert.match(broken.data.error, /JSON/);

  for (const badId of ['abc', '0', '-1', '1.5']) {
    assert.equal((await call('GET', `/posts/${badId}`)).status, 400, `id=${badId}`);
  }
  assert.equal((await call('PUT', '/posts/999999', { title: 'a', content: 'b' })).status, 404);
  assert.equal((await call('DELETE', '/posts/999999')).status, 404);
  assert.equal((await call('GET', '/unknown')).status, 404);
});

test('комментарии: добавление, список, защита от пустых, каскадное удаление', async () => {
  const { data: post } = await createPost();

  const added = await call('POST', `/posts/${post.id}/comments`, { author: 'Анна', text: 'Отлично!' });
  assert.equal(added.status, 201);
  assert.equal(added.data.post_id, post.id);
  await call('POST', `/posts/${post.id}/comments`, { author: 'Илья', text: 'Согласен' });

  const blank = await call('POST', `/posts/${post.id}/comments`, { author: 'Анна', text: '   \n  ' });
  assert.equal(blank.status, 400, 'комментарий из пробелов отклоняется');
  assert.ok(blank.data.details.text);

  const tooLong = await call('POST', `/posts/${post.id}/comments`, { author: 'Анна', text: 'x'.repeat(LIMITS.COMMENT_MAX + 1) });
  assert.equal(tooLong.status, 400);

  const list = await call('GET', `/posts/${post.id}/comments`);
  assert.deepEqual(list.data.map((c) => c.author), ['Анна', 'Илья'], 'по порядку добавления');
  assert.equal((await call('GET', `/posts/${post.id}`)).data.comments_count, 2);

  assert.equal((await call('POST', '/posts/999999/comments', { author: 'a', text: 'b' })).status, 404);

  assert.equal((await call('DELETE', `/comments/${added.data.id}`)).status, 204);
  assert.equal((await call('DELETE', `/comments/${added.data.id}`)).status, 404);

  await call('DELETE', `/posts/${post.id}`);
  assert.equal((await call('GET', `/posts/${post.id}/comments`)).status, 404);
});

test('лента: пагинация, сортировка по дате, превью, счётчик комментариев', async () => {
  // Отдельные даты в далёком прошлом и будущем, чтобы не зависеть от других тестов
  const oldest = (await createPost({ title: 'Самый старый', published_at: '2000-01-01T00:00:00Z' })).data;
  const newest = (await createPost({ title: 'Самый новый', content: 'а'.repeat(1000), published_at: '2100-01-01T00:00:00Z' })).data;
  await call('POST', `/posts/${newest.id}/comments`, { author: 'Тест', text: 'Комментарий' });

  const first = await call('GET', '/posts?page=1&limit=2&sort=new');
  assert.equal(first.status, 200);
  assert.equal(first.data.items.length, 2);
  assert.equal(first.data.items[0].id, newest.id);
  assert.equal(first.data.items[0].comments_count, 1);
  assert.equal(first.data.items[0].is_truncated, true);
  assert.ok(first.data.items[0].preview.length < 1000, 'в ленте только превью');
  assert.equal(first.data.items[0].content, undefined);

  const { total, totalPages } = first.data.pagination;
  assert.equal(totalPages, Math.ceil(total / 2));

  const oldFirst = await call('GET', '/posts?limit=1&sort=old');
  assert.equal(oldFirst.data.items[0].id, oldest.id);

  const beyond = await call('GET', `/posts?page=${totalPages + 1}&limit=2`);
  assert.deepEqual(beyond.data.items, [], 'страница за концом ленты пустая');

  assert.equal((await call('GET', '/posts?page=0')).status, 400);
  assert.equal((await call('GET', '/posts?limit=51')).status, 400);
  assert.equal((await call('GET', '/posts?sort=random')).status, 400);
});

test('XSS: HTML в тексте сохраняется как есть и отдаётся как данные JSON', async () => {
  const payload = '<img src=x onerror=alert(1)>';
  const { data } = await createPost({ title: payload });
  assert.equal(data.title, payload);
  const res = await fetch(`${baseUrl}/posts/${data.id}`);
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
});
