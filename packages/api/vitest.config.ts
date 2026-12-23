import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 15000,
    hookTimeout: 15000,
    fileParallelism: false,
    // better-sqlite3 é módulo nativo: em worker threads o processo às vezes cai com falha de segmentação (CI, código 139)
    pool: 'forks',
  },
});
