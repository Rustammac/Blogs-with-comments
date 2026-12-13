import express from 'express';
import { fileURLToPath } from 'node:url';
import { createRepository } from './db/repository.js';
import { createApiRouter } from './routes.js';
import { apiNotFound, errorHandler } from './errors.js';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));

/** Заголовки безопасности: CSP запрещает inline-скрипты и чужие источники (вторая линия защиты от XSS). */
function securityHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
  });
  next();
}

/**
 * Собирает Express-приложение. БД передаётся снаружи, поэтому тесты
 * запускают то же приложение на БД в памяти.
 * @param {import('better-sqlite3').Database} db
 */
export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createApiRouter(createRepository(db)));
  app.use('/api', apiNotFound);

  app.use(express.static(PUBLIC_DIR));
  app.use(errorHandler);
  return app;
}
