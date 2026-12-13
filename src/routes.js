import { Router } from 'express';
import { validatePost, validateComment, isValid } from '../public/js/validation.js';
import { badRequest, notFound } from './errors.js';
import { parseId, parseListQuery } from './params.js';

const POST_NOT_FOUND = 'Пост не найден';
const COMMENT_NOT_FOUND = 'Комментарий не найден';

/** Проверяет тело запроса общими правилами и бросает 400 с ошибками по полям. */
function validateBody(validator, body) {
  const { value, errors } = validator(body ?? {});
  if (!isValid(errors)) throw badRequest('Проверьте заполнение полей', errors);
  return value;
}

/** Маршруты REST API блога. */
export function createApiRouter(repo) {
  const router = Router();

  /** Находит пост по :id из пути или бросает 404. */
  function requirePost(rawId) {
    const post = repo.getPost(parseId(rawId));
    if (!post) throw notFound(POST_NOT_FOUND);
    return post;
  }

  // ---------- Посты ----------

  router.get('/posts', (req, res) => {
    const { page, limit, sort } = parseListQuery(req.query);
    const { items, total } = repo.listPosts({ page, limit, sort });
    res.json({
      items,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      sort,
    });
  });

  router.get('/posts/:id', (req, res) => {
    res.json(requirePost(req.params.id));
  });

  router.post('/posts', (req, res) => {
    const post = repo.createPost(validateBody(validatePost, req.body));
    res.status(201).location(`/api/posts/${post.id}`).json(post);
  });

  router.put('/posts/:id', (req, res) => {
    const id = parseId(req.params.id);
    const post = repo.updatePost(id, validateBody(validatePost, req.body));
    if (!post) throw notFound(POST_NOT_FOUND);
    res.json(post);
  });

  router.delete('/posts/:id', (req, res) => {
    if (!repo.deletePost(parseId(req.params.id))) throw notFound(POST_NOT_FOUND);
    res.status(204).end();
  });

  // ---------- Комментарии ----------

  router.get('/posts/:id/comments', (req, res) => {
    const post = requirePost(req.params.id);
    res.json(repo.listComments(post.id));
  });

  router.post('/posts/:id/comments', (req, res) => {
    const post = requirePost(req.params.id);
    const comment = repo.createComment(post.id, validateBody(validateComment, req.body));
    res.status(201).json(comment);
  });

  router.delete('/comments/:id', (req, res) => {
    if (!repo.deleteComment(parseId(req.params.id))) throw notFound(COMMENT_NOT_FOUND);
    res.status(204).end();
  });

  return router;
}
