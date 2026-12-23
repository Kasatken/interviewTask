import express from 'express';
import helmet from 'helmet';
import { fileURLToPath } from 'node:url';
import { errorHandler } from './api/error-handler';
import { createApiRouter } from './api/routes';
import type { Db } from './db/connection';

const PUBLIC_DIR = fileURLToPath(new URL('../public', import.meta.url));

export function createApp(db: Db) {
  const app = express();

  // Без этой настройки helmet переводит запросы на https, и локальный запуск по http ломается в Safari.
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.use(express.json({ limit: '10kb' }));
  app.use(express.static(PUBLIC_DIR));
  app.use('/api', createApiRouter(db));
  app.use(errorHandler);

  return app;
}
