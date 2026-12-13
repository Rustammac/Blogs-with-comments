import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { openDatabase } from './src/db/database.js';
import { seedDatabase } from './src/db/seed.js';
import { createApp } from './src/app.js';
import { DB_FILE } from './src/config.js';

const PORT = Number(process.env.PORT) || 3000;

mkdirSync(dirname(DB_FILE), { recursive: true });
const db = openDatabase(DB_FILE);

const seeded = seedDatabase(db);
if (seeded > 0) console.log(`База пустая — добавлены демо-данные: ${seeded} постов`);

const server = createApp(db).listen(PORT, () => {
  console.log(`Блог запущен: http://localhost:${PORT}`);
});

// Аккуратное завершение по Ctrl+C: закрываем сервер и файл БД
function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
