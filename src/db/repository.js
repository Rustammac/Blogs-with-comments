/**
 * Доступ к данным блога. Все запросы подготавливаются один раз при создании
 * репозитория и выполняются с параметрами — подстановка строк в SQL исключена
 * (защита от SQL-инъекций).
 */

/** Сколько символов текста поста показывать в превью. */
export const PREVIEW_LENGTH = 220;

/** Допустимые порядки сортировки ленты: значение параметра ?sort → направление в SQL. */
export const SORT_ORDERS = Object.freeze({ new: 'DESC', old: 'ASC' });
export const DEFAULT_SORT = 'new';

// Текущее время в формате, совпадающем с DEFAULT в schema.sql
const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/**
 * Запрос страницы ленты. Направление сортировки нельзя передать параметром,
 * поэтому для каждого направления готовится свой запрос из белого списка SORT_ORDERS.
 *
 * - substr(content, 1, N) режет превью прямо в БД, чтобы не гонять полный текст
 *   всех постов страницы на клиент;
 * - число комментариев считается коррелированным подзапросом: он выполняется
 *   только для постов текущей страницы (LIMIT) и идёт по индексу
 *   idx_comments_post_created, не просматривая таблицу comments целиком;
 * - второй ключ сортировки id делает порядок однозначным, если даты совпадают,
 *   иначе посты могли бы «прыгать» между страницами.
 */
function pageQuery(direction) {
  return `
    SELECT p.id,
           p.title,
           substr(p.content, 1, @previewLength)      AS preview,
           length(p.content) > @previewLength          AS is_truncated,
           p.published_at,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count
    FROM posts p
    ORDER BY p.published_at ${direction}, p.id ${direction}
    LIMIT @limit OFFSET @offset`;
}

/** Убирает служебные поля и приводит SQLite-флаги (0/1) к boolean. */
function toPostPreview(row) {
  return { ...row, is_truncated: Boolean(row.is_truncated) };
}

export function createRepository(db) {
  const stmt = {
    pageBySort: Object.fromEntries(
      Object.entries(SORT_ORDERS).map(([sort, direction]) => [sort, db.prepare(pageQuery(direction))]),
    ),
    countPosts: db.prepare('SELECT COUNT(*) AS total FROM posts'),
    getPost: db.prepare(`
      SELECT p.id, p.title, p.content, p.published_at,
             (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count
      FROM posts p
      WHERE p.id = ?`),
    // Если дата не передана, берётся текущее время (как DEFAULT в схеме)
    insertPost: db.prepare(`
      INSERT INTO posts (title, content, published_at)
      VALUES (@title, @content, COALESCE(@published_at, ${NOW_SQL}))`),
    // Если дата не передана, сохраняется прежняя дата публикации
    updatePost: db.prepare(`
      UPDATE posts
      SET title = @title,
          content = @content,
          published_at = COALESCE(@published_at, published_at)
      WHERE id = @id`),
    // Комментарии удаляются каскадно (ON DELETE CASCADE в schema.sql)
    deletePost: db.prepare('DELETE FROM posts WHERE id = ?'),
    listComments: db.prepare(`
      SELECT id, post_id, author, text, created_at
      FROM comments
      WHERE post_id = ?
      ORDER BY created_at ASC, id ASC`),
    getComment: db.prepare('SELECT id, post_id, author, text, created_at FROM comments WHERE id = ?'),
    insertComment: db.prepare(`
      INSERT INTO comments (post_id, author, text)
      VALUES (@post_id, @author, @text)`),
    deleteComment: db.prepare('DELETE FROM comments WHERE id = ?'),
  };

  return {
    /** Страница ленты и общее число постов. */
    listPosts({ page, limit, sort }) {
      const items = stmt.pageBySort[sort]
        .all({ previewLength: PREVIEW_LENGTH, limit, offset: (page - 1) * limit })
        .map(toPostPreview);
      const { total } = stmt.countPosts.get();
      return { items, total };
    },

    getPost(id) {
      return stmt.getPost.get(id) ?? null;
    },

    createPost(data) {
      const { lastInsertRowid } = stmt.insertPost.run(data);
      return this.getPost(lastInsertRowid);
    },

    /** Возвращает обновлённый пост или null, если поста нет. */
    updatePost(id, data) {
      const { changes } = stmt.updatePost.run({ ...data, id });
      return changes === 0 ? null : this.getPost(id);
    },

    /** true, если пост был и удалён. */
    deletePost(id) {
      return stmt.deletePost.run(id).changes > 0;
    },

    listComments(postId) {
      return stmt.listComments.all(postId);
    },

    createComment(postId, data) {
      const { lastInsertRowid } = stmt.insertComment.run({ ...data, post_id: postId });
      return stmt.getComment.get(lastInsertRowid);
    },

    deleteComment(id) {
      return stmt.deleteComment.run(id).changes > 0;
    },
  };
}
