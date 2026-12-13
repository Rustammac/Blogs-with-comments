import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_DIR = fileURLToPath(new URL('..', import.meta.url));

/** Файл БД: переменная окружения DB_FILE или data/blog.db в папке проекта (не зависит от текущей папки). */
export const DB_FILE = resolve(PROJECT_DIR, process.env.DB_FILE || 'data/blog.db');
