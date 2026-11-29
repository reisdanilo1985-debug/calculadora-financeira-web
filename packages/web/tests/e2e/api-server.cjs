// API local para os E2E (sem cron e sem Render): usa o build em packages/api/dist.
// Teses T2/T4 e Pré-fixada não precisam de índice externo nem de cache SQLite.
const path = require('path');
const os = require('os');
process.env.DATABASE_PATH = process.env.DATABASE_PATH || path.join(os.tmpdir(), 'correcao-e2e-cache.db');
process.env.DISABLE_RATE_LIMIT = '1';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:4173';
const { createApp } = require('../../../api/dist/app');
const port = Number(process.env.E2E_API_PORT || 3001);
createApp().listen(port, () => console.log(`API e2e em :${port}`));
