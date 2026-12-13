// Пересоздаёт файл БД и заполняет его демо-данными: npm run db:reset
import { rmSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openDatabase } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { DB_FILE } from '../src/config.js';

for (const suffix of ['', '-wal', '-shm']) rmSync(DB_FILE + suffix, { force: true });
mkdirSync(dirname(DB_FILE), { recursive: true });

const db = openDatabase(DB_FILE);
const count = seedDatabase(db);
db.close();
console.log(`БД ${DB_FILE} пересоздана, постов: ${count}`);
