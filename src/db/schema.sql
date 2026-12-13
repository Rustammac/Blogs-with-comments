-- Схема БД блога (SQLite).
-- Даты хранятся строкой ISO 8601 в UTC (например, 2026-12-11T09:30:00.000Z):
-- такие строки сортируются лексикографически так же, как по времени.

CREATE TABLE IF NOT EXISTS posts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT    NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
    content      TEXT    NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 20000),
    published_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS comments (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    -- ON DELETE CASCADE: при удалении поста его комментарии удаляются автоматически
    post_id    INTEGER NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
    author     TEXT    NOT NULL CHECK (length(trim(author)) BETWEEN 1 AND 100),
    -- защита от пустых комментариев на уровне БД (дублирует проверку в API)
    text       TEXT    NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 2000),
    created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Лента постов сортируется по дате публикации
CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts (published_at, id);

-- Подсчёт и вывод комментариев поста: поиск по post_id, порядок по created_at
CREATE INDEX IF NOT EXISTS idx_comments_post_created ON comments (post_id, created_at, id);
