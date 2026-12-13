import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SCHEMA_PATH = fileURLToPath(new URL('./schema.sql', import.meta.url));

/**
 * Открывает (или создаёт) файл SQLite и применяет схему.
 * @param {string} filename  Путь к файлу БД или ':memory:' для тестов
 */
export function openDatabase(filename) {
  const db = new Database(filename);
  // В SQLite внешние ключи по умолчанию выключены — без этого не сработает ON DELETE CASCADE
  db.pragma('foreign_keys = ON');
  // WAL: чтение не блокируется записью
  if (filename !== ':memory:') db.pragma('journal_mode = WAL');
  db.exec(readFileSync(SCHEMA_PATH, 'utf8'));
  return db;
}
