import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { TELAS, COBERTURA_DIALOGOS, abasDoCodigo, calculosTesouraria, SRC, type Grupo } from './layout/telas';
import { auditar, abrirTela } from './layout/auditar';

/**
 * Auditoria permanente de layout: nenhuma tela pode ter rolagem horizontal, elemento fora da
 * janela, filho estourando o pai, botão com texto cortado ou título espremido.
 * Telas/estados: layout/telas.ts (fonte única). Regras: layout/auditoria.js. Rodar: npm run test:layout.
 * Para salvar screenshots de cada tela/largura: LAYOUT_SHOTS=/caminho npm run test:layout
 */

/** Larguras exigidas (altura típica do aparelho). Paisagem = os mesmos celulares deitados (12C). */
const VIEWPORTS: Record<Grupo, { width: number; height: number }[]> = {
  celular: [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 412, height: 915 }],
  tablet: [{ width: 768, height: 1024 }],
  desktop: [{ width: 1280, height: 800 }, { width: 1440, height: 900 }],
  paisagem: [{ width: 740, height: 360 }, { width: 844, height: 390 }, { width: 915, height: 412 }],
};

const GRUPOS_PADRAO: Grupo[] = ['celular', 'tablet', 'desktop'];

for (const grupo of ['celular', 'tablet', 'desktop', 'paisagem'] as Grupo[]) {
  test.describe(`layout · ${grupo}`, () => {
    test.describe.configure({ mode: 'parallel' });
    // desktop: mouse (ponteiro fino), como no navegador do computador; demais: toque
    if (grupo === 'desktop') test.use({ isMobile: false, hasTouch: false });

    for (const tela of TELAS.filter((t) => (t.grupos ?? GRUPOS_PADRAO).includes(grupo))) {
      for (const vp of VIEWPORTS[grupo]) {
        test(`${tela.id} @ ${vp.width}x${vp.height}`, async ({ page }, info) => {
          await page.setViewportSize(vp);
          await abrirTela(page, tela);
          const problemas = await auditar(page);
          if (process.env.LAYOUT_SHOTS) {
            mkdirSync(process.env.LAYOUT_SHOTS, { recursive: true });
            await page.screenshot({ path: join(process.env.LAYOUT_SHOTS, `${tela.id}-${vp.width}x${vp.height}.png`), fullPage: true });
          }
          if (problemas.length) {
            await info.attach('tela.png', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
          }
          const msg = problemas.map((p) => `  [${tela.id} @ ${vp.width}px] ${p.regra}: ${p.seletor}${p.texto ? ` "${p.texto}"` : ''} — ${p.medidas}`).join('\n');
          expect(problemas, `Problemas de layout em "${tela.descricao}" (${vp.width}x${vp.height}):\n${msg}`).toEqual([]);
        });
      }
    }
  });
}

// ── Garantia de que nenhuma tela nova fica fora da auditoria ─────────────────
test.describe('layout · cobertura do registro de telas', () => {
  test('toda aba/rota declarada no código tem tela em layout/telas.ts', () => {
    const cobertas = new Set(TELAS.map((t) => t.aba));
    const faltando = abasDoCodigo().filter((a) => !cobertas.has(a));
    expect(faltando, `Abas sem tela na auditoria de layout (inclua em tests/e2e/layout/telas.ts): ${faltando.join(', ')}`).toEqual([]);
    expect(cobertas.has('landing')).toBe(true);
  });

  test('todo cálculo da Tesouraria tem tela com resultado', () => {
    const calc = calculosTesouraria();
    expect(calc.length).toBeGreaterThan(0);
    const ids = new Set(TELAS.map((t) => t.id));
    expect(calc.filter((c) => !ids.has(`tesouraria-${c.nome}`))).toEqual([]);
  });

  test('todo arquivo com diálogo/modal está mapeado para uma tela (ou tem motivo)', () => {
    const arquivos: string[] = [];
    const varrer = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const f = join(dir, n);
        if (statSync(f).isDirectory()) varrer(f);
        else if (/\.tsx$/.test(n) && /DialogContent|role="(alert)?dialog"|fixed inset-0/.test(readFileSync(f, 'utf8'))) arquivos.push(relative(SRC, f).replace(/\\/g, '/'));
      }
    };
    varrer(SRC);
    const ids = new Set(TELAS.map((t) => t.id));
    const semTela = arquivos.filter((f) => !COBERTURA_DIALOGOS[f]);
    expect(semTela, `Diálogos sem tela na auditoria (mapeie em COBERTURA_DIALOGOS): ${semTela.join(', ')}`).toEqual([]);
    const idsInexistentes = Object.values(COBERTURA_DIALOGOS).flatMap((v) => (Array.isArray(v) ? v : [])).filter((id) => !ids.has(id));
    expect(idsInexistentes).toEqual([]);
  });
});
