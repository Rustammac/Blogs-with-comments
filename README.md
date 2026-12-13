# Учебный блог — Лабораторная работа №8, вариант 7

Блог с постами и комментариями. Можно создавать, читать, изменять и удалять посты (CRUD), добавлять и удалять комментарии. Лента разбита на страницы и сортируется по дате.

**Стек:** HTML5, CSS3 (Flexbox и Grid), JavaScript ES6+ (ES-модули, `fetch`, `async/await`), Node.js, Express 5, SQLite (`better-sqlite3`).

## Что реализовано по заданию

| Требование варианта 7 | Где сделано |
|---|---|
| CRUD постов | `GET/POST/PUT/DELETE /api/posts`, модальное окно создания и редактирования |
| Добавление комментариев | `POST /api/posts/:id/comments`, модальное окно комментария |
| Список комментариев к посту | Страница поста `#/posts/:id`, `GET /api/posts/:id/comments` |
| Пагинация | `?page=&limit=` в API, навигация по страницам в ленте |
| Список постов с превью | В карточке — первые 220 символов, текст режется прямо в SQL (`substr`) |
| Индикатор количества комментариев | Значок с числом на карточке и странице поста, `comments_count` в API |
| Сортировка постов по дате | Список «Сначала новые / Сначала старые», `?sort=new|old` |
| Защита от пустых комментариев | Проверка на клиенте, на сервере и `CHECK` в БД; строка из одних пробелов тоже считается пустой |

Дополнительно:
- одни и те же правила валидации на клиенте и сервере (общий модуль `public/js/validation.js`);
- ошибки API 400, 404, 413 и 500 приходят с понятным текстом, ошибки по полям показываются под полями формы;
- защита от XSS: пользовательский текст выводится только через `textContent`, плюс заголовок `Content-Security-Policy`;
- доступность: семантические теги, `aria-label` у кнопок, `<dialog>` с фокусом внутри окна и закрытием по Esc, ссылка «Перейти к содержимому»;
- адаптивная вёрстка (mobile-first) и тёмная тема по настройке системы;
- 7 автотестов API, включая граничные значения.

## Запуск

Нужен Node.js 20 или новее (проверено на Node.js 24).

```powershell
cd lab8-blog
npm install
npm start
```

Откройте http://localhost:3000. При первом запуске создаётся файл `data/blog.db` с демо-данными: 12 постов и комментарии к ним.

| Команда | Что делает |
|---|---|
| `npm start` | Запуск сервера |
| `npm run dev` | Запуск с перезапуском при изменении файлов |
| `npm run db:reset` | Пересоздать БД с демо-данными (сначала остановите сервер) |
| `npm test` | Автотесты API (`node:test`, БД в памяти) |

Переменные окружения: `PORT` (по умолчанию 3000) и `DB_FILE` (по умолчанию `data/blog.db`).

## Схема БД

### ER-диаграмма

```mermaid
erDiagram
    POSTS ||--o{ COMMENTS : "имеет"
    POSTS {
        INTEGER id PK
        TEXT title "NOT NULL, 1..200 символов"
        TEXT content "NOT NULL, 1..20000 символов"
        TEXT published_at "ISO 8601 UTC, по умолчанию now"
    }
    COMMENTS {
        INTEGER id PK
        INTEGER post_id FK "ON DELETE CASCADE"
        TEXT author "NOT NULL, 1..100 символов"
        TEXT text "NOT NULL, 1..2000 символов"
        TEXT created_at "ISO 8601 UTC, по умолчанию now"
    }
```

То же текстом:

```
┌──────────────────────────┐          ┌──────────────────────────────┐
│ posts                    │          │ comments                     │
├──────────────────────────┤ 1     N  ├──────────────────────────────┤
│ PK id           INTEGER  │◄─────────┤ PK id            INTEGER     │
│    title        TEXT     │          │ FK post_id       INTEGER     │
│    content      TEXT     │          │    author        TEXT        │
│    published_at TEXT     │          │    text          TEXT        │
└──────────────────────────┘          │    created_at    TEXT        │
                                      └──────────────────────────────┘
Связь: один пост — много комментариев; при удалении поста его комментарии удаляются (ON DELETE CASCADE).
```

DDL лежит в [`src/db/schema.sql`](src/db/schema.sql). Индексы:
- `idx_posts_published_at (published_at, id)` — для сортировки ленты;
- `idx_comments_post_created (post_id, created_at, id)` — для подсчёта комментариев поста и вывода их по порядку.

Даты хранятся строками ISO 8601 в UTC. В таком формате сравнение строк совпадает с хронологическим порядком.

## API

Все ответы в JSON. Ошибка возвращается в формате `{ "error": "текст", "details": { "поле": "текст" } }`; поле `details` есть только у ошибок валидации.

| Метод | Адрес | Описание | Ответ |
|---|---|---|---|
| GET | `/api/posts?page=1&limit=5&sort=new` | Страница ленты: превью и число комментариев | 200; 400 при неверных параметрах |
| GET | `/api/posts/:id` | Пост целиком и число комментариев | 200; 400; 404 |
| POST | `/api/posts` | Создать пост `{title, content, published_at?}` | 201 и заголовок `Location`; 400 |
| PUT | `/api/posts/:id` | Изменить пост `{title, content, published_at?}` | 200; 400; 404 |
| DELETE | `/api/posts/:id` | Удалить пост вместе с комментариями | 204; 404 |
| GET | `/api/posts/:id/comments` | Комментарии поста (от старых к новым) | 200; 404 |
| POST | `/api/posts/:id/comments` | Добавить комментарий `{author, text}` | 201; 400; 404 |
| DELETE | `/api/comments/:id` | Удалить комментарий | 204; 404 |

Параметры ленты:
- `page` — целое число ≥ 1, по умолчанию 1;
- `limit` — от 1 до 50, по умолчанию 5;
- `sort` — `new` (по умолчанию) или `old`.

Если `published_at` не передан: при создании поста ставится текущее время, при изменении остаётся прежняя дата.

Пример ответа `GET /api/posts?page=1&limit=1`:

```json
{
  "items": [
    {
      "id": 1,
      "title": "Зачем нужен семантический HTML",
      "preview": "Теги header, main, article и nav …",
      "is_truncated": false,
      "published_at": "2026-12-11T00:57:12.345Z",
      "comments_count": 3
    }
  ],
  "pagination": { "page": 1, "limit": 1, "total": 12, "totalPages": 12 },
  "sort": "new"
}
```

### Примеры запросов (PowerShell)

В PowerShell 5.1 команда `curl` — это псевдоним `Invoke-WebRequest`, поэтому вызывается `curl.exe`. Удобнее всего `Invoke-RestMethod`:

```powershell
# Лента: вторая страница, сначала старые
Invoke-RestMethod "http://localhost:3000/api/posts?page=2&sort=old"

# Создать пост
$body = @{ title = 'Новый пост'; content = 'Текст поста' } | ConvertTo-Json
Invoke-RestMethod http://localhost:3000/api/posts -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))

# Изменить пост 1
$body = @{ title = 'Новый заголовок'; content = 'Новый текст' } | ConvertTo-Json
Invoke-RestMethod http://localhost:3000/api/posts/1 -Method Put -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))

# Добавить комментарий к посту 1
$body = @{ author = 'Анна'; text = 'Отличная статья!' } | ConvertTo-Json
Invoke-RestMethod http://localhost:3000/api/posts/1/comments -Method Post -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))

# Комментарии поста 1
Invoke-RestMethod http://localhost:3000/api/posts/1/comments

# Удалить пост 1 (вместе с комментариями)
Invoke-RestMethod http://localhost:3000/api/posts/1 -Method Delete
```

То же через curl (bash, Git Bash):

```bash
curl "http://localhost:3000/api/posts?page=1&limit=5&sort=new"
curl -X POST http://localhost:3000/api/posts -H "Content-Type: application/json" -d '{"title":"Новый пост","content":"Текст"}'
curl -X POST http://localhost:3000/api/posts/1/comments -H "Content-Type: application/json" -d '{"author":"Анна","text":"   "}'
# → 400 {"error":"Проверьте заполнение полей","details":{"text":"Поле «Комментарий» не может быть пустым"}}
```

## Структура проекта

```
lab8-blog/
├── server.js                 запуск: открывает БД, заполняет демо-данными, стартует HTTP-сервер
├── src/
│   ├── app.js                сборка Express-приложения (middleware, статика, обработка ошибок)
│   ├── routes.js             маршруты REST API
│   ├── params.js             разбор id, page, limit, sort
│   ├── errors.js             HttpError и единый обработчик ошибок
│   ├── config.js             путь к файлу БД
│   └── db/
│       ├── schema.sql        DDL: таблицы, ограничения, индексы
│       ├── database.js       подключение к SQLite и PRAGMA foreign_keys
│       ├── repository.js     SQL-запросы с комментариями
│       └── seed.js           демо-данные
├── public/                   фронтенд (раздаётся как статика)
│   ├── index.html            разметка и три модальных окна <dialog>
│   ├── css/styles.css        стили, mobile-first
│   └── js/
│       ├── main.js           маршрутизация по hash, отрисовка, обработчики
│       ├── api.js            обёртка над fetch, ApiError
│       ├── dom.js            создание элементов без innerHTML, форматирование дат
│       ├── forms.js          модальные формы, вывод ошибок у полей
│       └── validation.js     правила валидации (общие для клиента и сервера)
├── scripts/reset-db.js       пересоздание БД
└── test/api.test.js          автотесты API
```

## Ревью кода

**Читаемость**
- Каждый модуль отвечает за одно: маршруты, параметры, SQL, ошибки; на клиенте — API, DOM, формы и отрисовка.
- Нет «магических строк»: значения сортировки (`SORT_ORDERS`, `SORT`), длины полей (`LIMITS`), размер страницы и длина превью вынесены в константы.
- Неочевидные SQL-запросы прокомментированы в `repository.js` и `schema.sql`: коррелированный подзапрос для числа комментариев, второй ключ сортировки `id`, `COALESCE` для необязательной даты.

**Отсутствие дублирования**
- Правила валидации описаны один раз в `validation.js`: их импортирует и браузер, и сервер. Атрибуты `maxlength` в формах тоже берутся оттуда.
- Все обращения к серверу идут через одну функцию `request()` в `api.js`, там же обрабатываются ошибки.
- Кнопки «Изменить» и «Удалить» строит одна функция `ownerActions()` для ленты и страницы поста.

**Семантика**
- Используются `header`, `main`, `footer`, `section`, `article`, `nav`, `time datetime`, а комментарии выводятся списком `ol`.
- Иерархия заголовков: `h1` у страницы, `h2` у карточек и разделов.

**Доступность**
- Модальные окна сделаны на `<dialog>` + `showModal()`: фокус остаётся внутри окна, работает Esc, фон недоступен. После закрытия фокус возвращается на кнопку, открывшую окно.
- У кнопок с одинаковым текстом («Удалить», «Изменить») есть `aria-label` с названием поста.
- Ошибки полей связаны с полями через `aria-describedby` и `aria-invalid`; статусы и уведомления объявляются через `aria-live`.
- Видимая рамка фокуса (`:focus-visible`), ссылка «Перейти к содержимому», учёт `prefers-reduced-motion`, кнопки высотой не меньше 40 px.

**Производительность**
- В ленту не передаётся полный текст постов, только превью длиной 220 символов (`substr` в SQL).
- Комментарии считаются только для постов текущей страницы и по индексу.
- Запросы SQL подготавливаются один раз при старте. WAL-режим SQLite не блокирует чтение во время записи.
- Ответ на устаревший запрос (если пользователь быстро переключил страницу) отбрасывается.

**Безопасность**
- SQL выполняется только с параметрами. Направление сортировки выбирается из белого списка.
- В HTML нет `innerHTML`; заголовок CSP запрещает inline-скрипты.
- Тело запроса ограничено 100 КБ, `id` проверяется (`abc`, `0`, `-1`, `1.5` → 400).
- Внутренние ошибки пишутся в лог сервера, а клиент получает только общее сообщение.

## Тесты

```powershell
npm test
```

Проверяется: CRUD поста; валидация (пустые поля, пробелы, неверная дата, неверный тип); граница длины заголовка (200 и 201 символ); битый JSON; неверные и несуществующие `id`; комментарии (пустые, слишком длинные, к несуществующему посту, каскадное удаление); пагинация, сортировка, превью, счётчик комментариев; хранение HTML как обычного текста и заголовок CSP.
