import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/**
 * Só o preview do front (sem a API local): os E2E da 12C não dependem de rede — mocam /api.
 * Uso: npx vite build && E2E_BROWSER=playwright npx playwright test -c playwright.12c.config.ts auditoria12c
 */
const PORT = Number(process.env.E2E_PORT || 4173);
export default defineConfig({
  ...base,
  webServer: [{ command: `npx vite preview --port ${PORT} --strictPort`, url: `http://localhost:${PORT}`, reuseExistingServer: !process.env.CI, timeout: 60_000 }],
});
