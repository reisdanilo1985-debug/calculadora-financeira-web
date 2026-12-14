import { defineConfig } from '@playwright/test';

// Chrome do sistema (sem baixar browsers do Playwright). Configurável por env:
//   E2E_CHROME_PATH  → executablePath (padrão /usr/bin/google-chrome)
//   E2E_CHROME_CHANNEL → se definido (ex.: "chrome"), usa o channel em vez do caminho
const channel = process.env.E2E_CHROME_CHANNEL;
const executablePath = process.env.E2E_CHROME_PATH || '/usr/bin/google-chrome';
const PORT = Number(process.env.E2E_PORT || 4173);

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.e2e\.ts/,
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // service workers bloqueados: o teste não depende de cache do PWA
    serviceWorkers: 'block',
    launchOptions: process.env.E2E_BROWSER === 'playwright'
      ? { args: ['--no-sandbox'] } // chromium baixado por `npx playwright install` (CI)
      : channel ? { channel, args: ['--no-sandbox'] } : { executablePath, args: ['--no-sandbox'] },
  },
  // A auditoria de layout (~300 testes em paralelo) roda DEPOIS dos e2e funcionais: rodando junto, a
  // contenção de CPU fazia testes sensíveis a tempo (expect de 5 s) falharem. Só ela: npm run test:layout.
  projects: [
    { name: 'e2e', testIgnore: /layout-(overflow|auditoria)\.e2e\.ts/ },
    { name: 'layout', testMatch: /layout-(overflow|auditoria)\.e2e\.ts/, dependencies: ['e2e'] },
  ],
  webServer: [
    {
      // Exige `vite build` prévio (script test:e2e faz isso)
      command: `npx vite preview --port ${PORT} --strictPort`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // API real (core + rotas) para conferir UI × core; exige core/api compilados
      command: 'node tests/e2e/api-server.cjs',
      url: `http://localhost:${process.env.E2E_API_PORT || 3001}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
