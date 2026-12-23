import { createApp } from './app';
import { DB_FILE, HOST, PORT } from './config';
import { openDb } from './db/connection';
import { selectProducts } from './db/operations';
import { loadSeed } from './seed';

const db = openDb(DB_FILE);
if (selectProducts(db).length === 0) loadSeed(db);

createApp(db).listen(PORT, HOST, (error) => {
  if (error) throw error;
  console.log(`http://localhost:${PORT}`);
});
