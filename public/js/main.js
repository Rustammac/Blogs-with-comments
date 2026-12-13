/**
 * Точка входа фронтенда: маршрутизация по hash, отрисовка ленты и страницы поста,
 * обработчики модальных окон. Запросы к серверу — в api.js, DOM-помощники — в dom.js.
 *
 * Маршруты:
 *   #/?page=2&sort=old  — лента постов
 *   #/posts/5           — пост с комментариями
 */
import { api } from './api.js';
import { LIMITS, validatePost, validateComment, isValid } from './validation.js';
import { el, paragraphs, timeEl, plural, commentsLabel, toLocalInputValue, fromLocalInputValue, toast } from './dom.js';
import { openDialog, closeDialog, setupDialog, showErrors, clearErrors, submitWith } from './forms.js';

const PAGE_SIZE = 5;
const SORT = Object.freeze({ NEW: 'new', OLD: 'old' });
const AUTHOR_STORAGE_KEY = 'blog.commentAuthor';
const SITE_TITLE = 'Учебный блог';

const $ = (id) => document.getElementById(id);
const ui = {
  listView: $('list-view'),
  postView: $('post-view'),
  postList: $('post-list'),
  listStatus: $('list-status'),
  pagination: $('pagination'),
  sortSelect: $('sort-select'),
  postDialog: $('post-dialog'),
  postForm: $('post-form'),
  postDialogTitle: $('post-dialog-title'),
  commentDialog: $('comment-dialog'),
  commentForm: $('comment-form'),
  commentPostTitle: $('comment-post-title'),
  commentCounter: $('comment-text-counter'),
  confirmDialog: $('confirm-dialog'),
  confirmMessage: $('confirm-message'),
};

/** Последний адрес ленты: на него ведёт ссылка «Ко всем постам». */
let lastListHash = '#/';
/** Номер текущей отрисовки: ответы на устаревшие запросы игнорируются. */
let renderToken = 0;
/** Пост, который сейчас редактируется (null — создание нового). */
let editingPost = null;
/** Пост, к которому пишется комментарий. */
let commentingPost = null;

// ---------------------------------------------------------------- маршрутизация

function parseRoute() {
  const [path, query = ''] = (location.hash.slice(1) || '/').split('?');
  const postMatch = path.match(/^\/posts\/(\d+)$/);
  if (postMatch) return { name: 'post', id: Number(postMatch[1]) };

  const params = new URLSearchParams(query);
  const page = Number.parseInt(params.get('page'), 10);
  return {
    name: 'list',
    page: page > 0 ? page : 1,
    sort: params.get('sort') === SORT.OLD ? SORT.OLD : SORT.NEW,
  };
}

const listHash = (page, sort) => `#/?page=${page}&sort=${sort}`;
const postHash = (id) => `#/posts/${id}`;

/** Перерисовывает текущий маршрут (после изменения данных). */
function render() {
  const route = parseRoute();
  return route.name === 'post' ? renderPostPage(route.id) : renderList(route);
}

function showView(name) {
  ui.listView.hidden = name !== 'list';
  ui.postView.hidden = name !== 'post';
}

// ---------------------------------------------------------------- лента

async function renderList({ page, sort }) {
  const token = ++renderToken;
  showView('list');
  lastListHash = listHash(page, sort);
  ui.sortSelect.value = sort;
  ui.postList.setAttribute('aria-busy', 'true');
  ui.listStatus.textContent = 'Загрузка…';
  document.title = SITE_TITLE;

  let data;
  try {
    data = await api.listPosts({ page, limit: PAGE_SIZE, sort });
  } catch (error) {
    if (token !== renderToken) return;
    ui.postList.replaceChildren();
    ui.pagination.replaceChildren();
    ui.listStatus.textContent = error.message;
    ui.postList.setAttribute('aria-busy', 'false');
    return;
  }
  if (token !== renderToken) return;

  const { items, pagination } = data;
  // Страница за пределами ленты (например, после удаления последнего поста на ней)
  if (pagination.total > 0 && page > pagination.totalPages) {
    location.replace(listHash(pagination.totalPages, sort));
    return;
  }

  ui.postList.replaceChildren(...items.map(postCard));
  ui.postList.setAttribute('aria-busy', 'false');
  ui.listStatus.textContent = pagination.total === 0
    ? 'Постов пока нет — создайте первый!'
    : `Всего ${pagination.total} ${plural(pagination.total, ['пост', 'поста', 'постов'])}, страница ${page} из ${pagination.totalPages}`;
  renderPagination(pagination, sort);
}

/** Индикатор количества комментариев: иконка + число, для скринридера — полная фраза. */
function commentsBadge(count) {
  return el('span', { className: 'badge', title: commentsLabel(count) },
    el('span', { className: 'badge__icon', 'aria-hidden': 'true' }),
    el('span', { 'aria-hidden': 'true', text: String(count) }),
    el('span', { className: 'visually-hidden', text: commentsLabel(count) }),
  );
}

function postCard(post) {
  const titleId = `post-card-title-${post.id}`;
  return el('article', { className: 'card post-card', 'aria-labelledby': titleId },
    el('header', { className: 'post-card__head' },
      el('h2', { className: 'post-card__title', id: titleId },
        el('a', { href: postHash(post.id), text: post.title }),
      ),
      el('p', { className: 'meta' }, timeEl(post.published_at), commentsBadge(post.comments_count)),
    ),
    el('p', { className: 'post-card__preview', text: post.is_truncated ? `${post.preview.trimEnd()}…` : post.preview }),
    el('footer', { className: 'actions' },
      el('a', { className: 'btn btn--link', href: postHash(post.id), 'aria-label': `Читать пост «${post.title}»`, text: 'Читать далее' }),
      el('button', {
        className: 'btn', type: 'button', text: 'Комментировать',
        'aria-label': `Комментировать пост «${post.title}»`,
        onClick: () => openCommentDialog(post),
      }),
      ...ownerActions(post),
    ),
  );
}

/** Кнопки «Изменить» и «Удалить» — одинаковые в ленте и на странице поста. */
function ownerActions(post) {
  return [
    el('button', {
      className: 'btn', type: 'button', text: 'Изменить',
      'aria-label': `Изменить пост «${post.title}»`,
      onClick: () => openPostDialog(post),
    }),
    el('button', {
      className: 'btn btn--danger-outline', type: 'button', text: 'Удалить',
      'aria-label': `Удалить пост «${post.title}»`,
      onClick: () => deletePost(post),
    }),
  ];
}

/** Номера страниц: первая, последняя и соседи текущей; пропуски — «…». */
function pageNumbers(current, total) {
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const result = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) result.push(null);
    result.push(p);
  });
  return result;
}

function renderPagination({ page, totalPages }, sort) {
  if (totalPages <= 1) {
    ui.pagination.replaceChildren();
    return;
  }
  const link = (target, text, label, disabled) => disabled
    ? el('span', { className: 'page page--disabled', 'aria-disabled': 'true', text })
    : el('a', { className: 'page', href: listHash(target, sort), 'aria-label': label, text });

  const items = pageNumbers(page, totalPages).map((p) => {
    if (p === null) return el('li', { className: 'page page--gap', 'aria-hidden': 'true', text: '…' });
    const current = p === page;
    return el('li', {},
      el('a', {
        className: current ? 'page page--current' : 'page',
        href: listHash(p, sort),
        'aria-label': `Страница ${p}`,
        'aria-current': current ? 'page' : null,
        text: String(p),
      }),
    );
  });

  ui.pagination.replaceChildren(el('ul', { className: 'pagination__list' },
    el('li', {}, link(page - 1, '←', 'Предыдущая страница', page === 1)),
    ...items,
    el('li', {}, link(page + 1, '→', 'Следующая страница', page === totalPages)),
  ));
}

// ---------------------------------------------------------------- страница поста

async function renderPostPage(id) {
  const token = ++renderToken;
  showView('post');
  ui.postView.setAttribute('aria-busy', 'true');
  ui.postView.replaceChildren(el('p', { className: 'status', role: 'status', text: 'Загрузка…' }));

  let post;
  let comments;
  try {
    [post, comments] = await Promise.all([api.getPost(id), api.listComments(id)]);
  } catch (error) {
    if (token !== renderToken) return;
    ui.postView.removeAttribute('aria-busy');
    ui.postView.replaceChildren(
      backLink(),
      el('h1', { tabindex: '-1', text: error.status === 404 ? 'Пост не найден' : 'Не удалось загрузить пост' }),
      el('p', { className: 'status', text: error.message }),
    );
    ui.postView.querySelector('h1').focus();
    return;
  }
  if (token !== renderToken) return;

  document.title = `${post.title} — ${SITE_TITLE}`;
  ui.postView.removeAttribute('aria-busy');
  ui.postView.setAttribute('aria-labelledby', 'post-title');
  ui.postView.replaceChildren(
    backLink(),
    el('article', { className: 'card post-full' },
      el('header', {},
        el('h1', { id: 'post-title', tabindex: '-1', text: post.title }),
        el('p', { className: 'meta' }, timeEl(post.published_at), commentsBadge(post.comments_count)),
      ),
      el('div', { className: 'post-full__content' }, ...paragraphs(post.content)),
      el('footer', { className: 'actions' }, ...ownerActions(post)),
    ),
    commentsSection(post, comments),
  );
  $('post-title').focus();
}

function backLink() {
  return el('a', { className: 'back-link', href: lastListHash, text: '← Ко всем постам' });
}

function commentsSection(post, comments) {
  const list = comments.length === 0
    ? el('p', { className: 'status', text: 'Комментариев пока нет — будьте первым.' })
    : el('ol', { className: 'comment-list' }, ...comments.map(commentItem));

  return el('section', { className: 'comments', 'aria-labelledby': 'comments-title' },
    el('div', { className: 'view__head' },
      el('h2', { id: 'comments-title', text: `Комментарии (${comments.length})` }),
      el('button', {
        className: 'btn btn--primary', type: 'button', text: 'Написать комментарий',
        onClick: () => openCommentDialog(post),
      }),
    ),
    list,
  );
}

function commentItem(comment) {
  return el('li', { className: 'comment' },
    el('article', { 'aria-label': `Комментарий от ${comment.author}` },
      el('header', { className: 'comment__head' },
        el('strong', { className: 'comment__author', text: comment.author }),
        timeEl(comment.created_at),
      ),
      el('p', { className: 'comment__text', text: comment.text }),
      el('button', {
        className: 'btn btn--small btn--danger-outline', type: 'button', text: 'Удалить',
        'aria-label': `Удалить комментарий от ${comment.author}`,
        onClick: () => deleteComment(comment),
      }),
    ),
  );
}

// ---------------------------------------------------------------- пост: создание, правка, удаление

function openPostDialog(post = null) {
  editingPost = post;
  const form = ui.postForm;
  form.reset();
  clearErrors(form);
  ui.postDialogTitle.textContent = post ? 'Редактирование поста' : 'Новый пост';
  if (post) {
    form.elements.title.value = post.title;
    form.elements.content.value = post.content ?? '';
    form.elements.published_at.value = toLocalInputValue(post.published_at);
  }
  // Исходное значение даты: если его не меняли, дата на сервере останется точной до миллисекунд
  form.elements.published_at.dataset.initial = form.elements.published_at.value;
  openDialog(ui.postDialog);
  // В ленте у поста есть только превью — полный текст подгружаем перед редактированием
  if (post && post.content === undefined) loadFullContent(post.id);
}

async function loadFullContent(id) {
  const field = ui.postForm.elements.content;
  field.disabled = true;
  try {
    const full = await api.getPost(id);
    if (editingPost?.id === id) {
      editingPost = full;
      field.value = full.content;
    }
  } catch (error) {
    showErrors(ui.postForm, {}, error.message);
  } finally {
    field.disabled = false;
  }
}

async function handlePostSubmit(event) {
  event.preventDefault();
  const form = ui.postForm;
  const dateField = form.elements.published_at;
  const input = {
    title: form.elements.title.value,
    content: form.elements.content.value,
    // datetime-local хранит время с точностью до минуты; неизменённую дату не отправляем (null = оставить как есть)
    published_at: dateField.value === dateField.dataset.initial ? null : fromLocalInputValue(dateField.value),
  };
  const { value, errors } = validatePost(input);
  if (!isValid(errors)) return showErrors(form, errors);

  let saved;
  const ok = await submitWith(form, async () => {
    saved = editingPost ? await api.updatePost(editingPost.id, value) : await api.createPost(value);
  });
  if (!ok) return;

  const created = !editingPost;
  closeDialog(ui.postDialog);
  toast(created ? 'Пост опубликован' : 'Изменения сохранены', 'success');
  if (created) location.hash = postHash(saved.id);
  else render();
}

async function deletePost(post) {
  const confirmed = await confirmAction(`Пост «${post.title}» и все комментарии к нему будут удалены без возможности восстановления.`);
  if (!confirmed) return;
  try {
    await api.deletePost(post.id);
    toast('Пост удалён', 'success');
    if (parseRoute().name === 'post') location.hash = lastListHash;
    else render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

// ---------------------------------------------------------------- комментарии

function openCommentDialog(post) {
  commentingPost = post;
  const form = ui.commentForm;
  form.reset();
  clearErrors(form);
  ui.commentPostTitle.textContent = `к посту «${post.title}»`;
  form.elements.author.value = readSavedAuthor();
  updateCounter();
  openDialog(ui.commentDialog);
  (form.elements.author.value ? form.elements.text : form.elements.author).focus();
}

function updateCounter() {
  const length = ui.commentForm.elements.text.value.trim().length;
  ui.commentCounter.textContent = `${length} / ${LIMITS.COMMENT_MAX}`;
}

async function handleCommentSubmit(event) {
  event.preventDefault();
  const form = ui.commentForm;
  // Защита от пустого комментария: строка из пробелов отсекается здесь и ещё раз на сервере
  const { value, errors } = validateComment({ author: form.elements.author.value, text: form.elements.text.value });
  if (!isValid(errors)) return showErrors(form, errors);

  const ok = await submitWith(form, () => api.addComment(commentingPost.id, value));
  if (!ok) return;

  saveAuthor(value.author);
  closeDialog(ui.commentDialog);
  toast('Комментарий добавлен', 'success');
  render();
}

async function deleteComment(comment) {
  if (!(await confirmAction(`Удалить комментарий от ${comment.author}?`))) return;
  try {
    await api.deleteComment(comment.id);
    toast('Комментарий удалён', 'success');
    render();
  } catch (error) {
    toast(error.message, 'error');
  }
}

// Имя автора запоминается в браузере, чтобы не вводить его каждый раз.
// Хранилище может быть недоступно (приватный режим) — тогда просто не запоминаем.
function readSavedAuthor() {
  try { return localStorage.getItem(AUTHOR_STORAGE_KEY) ?? ''; } catch { return ''; }
}
function saveAuthor(name) {
  try { localStorage.setItem(AUTHOR_STORAGE_KEY, name); } catch { /* не критично */ }
}

// ---------------------------------------------------------------- подтверждение

/**
 * Модальное подтверждение; resolve(true), если нажали «Удалить».
 * Ответ берётся из submit (кнопка-отправитель) — он приходит синхронно при нажатии;
 * close нужен для отмены по Esc и клику по фону. Promise выполняется один раз.
 */
function confirmAction(message) {
  const dialog = ui.confirmDialog;
  const form = dialog.querySelector('form');
  ui.confirmMessage.textContent = message;
  openDialog(dialog);
  return new Promise((resolve) => {
    const finish = (confirmed) => {
      form.removeEventListener('submit', onSubmit);
      dialog.removeEventListener('close', onClose);
      resolve(confirmed);
    };
    const onSubmit = (event) => finish(event.submitter?.value === 'confirm');
    const onClose = () => finish(false);
    form.addEventListener('submit', onSubmit);
    dialog.addEventListener('close', onClose);
  });
}

// ---------------------------------------------------------------- запуск

function init() {
  // Ограничения длины берутся из общего модуля валидации — те же, что на сервере
  ui.postForm.elements.title.maxLength = LIMITS.TITLE_MAX;
  ui.postForm.elements.content.maxLength = LIMITS.CONTENT_MAX;
  ui.commentForm.elements.author.maxLength = LIMITS.AUTHOR_MAX;
  ui.commentForm.elements.text.maxLength = LIMITS.COMMENT_MAX;

  [ui.postDialog, ui.commentDialog, ui.confirmDialog].forEach(setupDialog);
  ui.postForm.addEventListener('submit', handlePostSubmit);
  ui.commentForm.addEventListener('submit', handleCommentSubmit);
  ui.commentForm.elements.text.addEventListener('input', updateCounter);
  $('new-post-btn').addEventListener('click', () => openPostDialog());
  ui.sortSelect.addEventListener('change', () => { location.hash = listHash(1, ui.sortSelect.value); });

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo({ top: 0 });
  });
  render();
}

init();
