/** Gera falhas.md e contagens (só com AUDITORIA_GERAR=1). Não faz parte da suíte normal. */
import { describe, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { executarTodos } from './runner';
import { FALHAS_TECLAS } from './falhas-teclas';
import { CLASSES_FORMATO, FALHAS_CONHECIDAS } from './falhas-conhecidas';

describe.skipIf(!process.env.AUDITORIA_GERAR)('gerar falhas.md', () => {
  it('escreve', () => {
    const res = executarTodos();
    const L: string[] = ['# Falhas confirmadas — Estágio 2 (motor 12C × manual)', '',
      'Gerado por `packages/core/tests/hp12c/__auditoria__/gerar-falhas.test.ts` (AUDITORIA_GERAR=1). Gabarito = manual-pt.pdf; esperados não foram alterados. Cada caso roda como `it.fails` (suíte verde até a correção; fica vermelha quando corrigido).', '',
      '| id | página (PDF) | teclas | esperado | obtido | grupo / hipótese de causa |', '|---|---|---|---|---|---|'];
    const esc = (s: string) => s.replace(/\|/g, '\\|');
    for (const r of res) {
      const k = FALHAS_CONHECIDAS[r.caso.id];
      if (!k || r.pendente) continue;
      const teclas = r.caso.teclas.join(' ');
      const esp = r.falhas.map((f) => `[${f.tokenIdx}] ${f.esperado}`).join('; ');
      const obt = r.falhas.map((f) => `[${f.tokenIdx}] ${f.obtido}`).join('; ');
      L.push(`| ${r.caso.id} | ${r.caso.pagina_pdf}${r.caso.pagina_impressa !== r.caso.pagina_pdf ? ` (impr. ${r.caso.pagina_impressa})` : ''} | \`${esc(teclas)}\` | ${esc(esp)} | ${esc(obt)} | **${k.grupo}** — ${esc(k.hipotese)} |`);
    }
    L.push('', '## Falhas dos testes de tecla (teclas.test.ts)', '', '| id | página (PDF) | teclas | esperado | obtido | hipótese de causa |', '|---|---|---|---|---|---|');
    for (const f of FALHAS_TECLAS) L.push(`| ${f.id} | ${f.pag} | \`${esc(f.teclas)}\` | ${esc(f.esperado)} | ${esc(f.obtido)} | ${esc(f.hip)} |`);
    L.push('', '## Diferenças só de formato (valor confere)', '');
    for (const [classe, info] of Object.entries(CLASSES_FORMATO)) {
      const it2 = res.flatMap((r) => r.formato.filter((f) => f.classe === classe).map((f) => `${r.caso.id} (p. ${r.caso.pagina_pdf}) esperado "${f.esperado}" obtido "${f.obtido}"`));
      L.push(`### ${info.titulo}`, `Hipótese: ${info.hipotese}. ${it2.length} ocorrência(s):`, ...it2.slice(0, 40).map((x) => `- ${x}`), '');
    }
    L.push('## Erratas aplicadas pelo runner (gabarito inalterado)', '');
    for (const r of res) if (r.errata) L.push(`- **${r.caso.id}** — ${r.errata}`);
    const por: Record<string, Record<string, number>> = {};
    for (const r of res) {
      const f = (por[r.caso.funcao] ??= { total: 0, passou: 0, falha: 0, pendente: 0 });
      f.total++;
      if (r.pendente) f.pendente++; else if (FALHAS_CONHECIDAS[r.caso.id]) f.falha++; else f.passou++;
    }
    L.push('', '## Contagem por família', '', '| família | total | passou | it.fails | skip pendente |', '|---|---|---|---|---|');
    for (const [fam, v] of Object.entries(por)) L.push(`| ${fam} | ${v.total} | ${v.passou} | ${v.falha} | ${v.pendente} |`);
    writeFileSync('/workspace/calc-fin/auditoria-12c/falhas.md', L.join('\n') + '\n');
  });
});
