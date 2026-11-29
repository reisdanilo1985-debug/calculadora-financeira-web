// Roda os testes da API só se o better-sqlite3 (binário nativo) estiver utilizável.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url);
try {
  const D = require('better-sqlite3');
  new D(':memory:').close();
} catch (e) {
  console.warn(`\n[test] PULANDO testes da API: better-sqlite3 indisponível neste ambiente (${String(e.message).split('\n')[0]}).`);
  console.warn('[test] Para rodar: instale com toolchain nativa (npm rebuild better-sqlite3) ou use um Node LTS com binário pré-compilado.\n');
  process.exit(0);
}
const r = spawnSync('npm', ['run', 'test', '--workspace=packages/api'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
