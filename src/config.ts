import { fileURLToPath } from 'node:url';

export const DB_FILE = process.env.DB_FILE ?? fileURLToPath(new URL('../data/app.db', import.meta.url));
export const PORT = Number(process.env.PORT ?? 3000);
export const HOST = process.env.HOST ?? '127.0.0.1';
