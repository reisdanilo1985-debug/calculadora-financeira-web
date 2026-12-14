import { test, expect, type Page } from '@playwright/test';
import { TELAS } from './layout/telas';
import { abrirTela, auditar, type Problema } from './layout/auditar';

/**
 * Testes da PRÓPRIA auditoria (layout/auditoria.js): injeta defeitos conhecidos numa tela real e exige
 * que sejam reportados; e um caso legítimo (rolagem horizontal intencional) que NÃO pode falhar.
 * Sem eles, um buraco na auditoria (ex.: contêiner overflow-y-auto isentando a subárvore) passa batido.
 */

const TELA = TELAS.find((t) => t.id === 'ptax-resultado')!;

async function abrir(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrirTela(page, TELA);
  // linha de base: a tela, sem injeção, está limpa
  expect(await auditar(page), 'a tela-base já deveria estar limpa').toEqual([]);
}

/** Injeta HTML como último filho do primeiro elemento que casa com `pai`. */
const injetar = (page: Page, pai: string, html: string) =>
  page.evaluate(([p, h]) => {
    const alvo = document.querySelector(p)!;
    if (!alvo) throw new Error(`pai não encontrado: ${p}`);
    alvo.insertAdjacentHTML('beforeend', h);
  }, [pai, html]);

const regras = (ps: Problema[]) => ps.map((p) => p.regra);

test.describe('layout · testes da própria auditoria (negativos)', () => {
  test('div largo dentro de section.overflow-y-auto é reportado', async ({ page }) => {
    await abrir(page);
    await injetar(page, 'section.overflow-y-auto', '<div id="neg-div" style="width:700px;height:20px;background:red"></div>');
    const ps = await auditar(page);
    expect(regras(ps), JSON.stringify(ps)).toContain('rolagem-horizontal-indevida');
    // a auditoria reporta só o mais externo (a section); o div largo é o motivo da rolagem
    expect(ps.some((p) => p.regra === 'rolagem-horizontal-indevida' && /section/.test(p.seletor)), JSON.stringify(ps)).toBe(true);
  });

  test('botão largo dentro de section.overflow-y-auto é reportado', async ({ page }) => {
    await abrir(page);
    await injetar(page, 'section.overflow-y-auto', '<button id="neg-btn" style="width:700px;height:40px">Largo</button>');
    const ps = await auditar(page);
    expect(ps.some((p) => p.regra === 'rolagem-horizontal-indevida' && /section/.test(p.seletor)), JSON.stringify(ps)).toBe(true);
  });

  test('botão só com ícone recortado por ancestral overflow-hidden é reportado', async ({ page }) => {
    await abrir(page);
    await injetar(page, 'section.overflow-y-auto',
      '<div style="display:flex;width:200px;overflow:hidden"><div style="flex:none;width:180px;height:44px"></div>'
      + '<button id="neg-icone" aria-label="x" style="flex:none;width:44px;height:44px"><svg width="20" height="20"><rect width="20" height="20"/></svg></button></div>');
    const ps = await auditar(page);
    expect(ps.some((p) => /neg-icone/.test(p.seletor) && p.regra === 'recortado'), JSON.stringify(ps)).toBe(true);
  });

  test('input e svg recortados por overflow-hidden também são reportados', async ({ page }) => {
    await abrir(page);
    await injetar(page, 'section.overflow-y-auto',
      '<div style="width:200px;overflow:hidden"><input id="neg-input" style="margin-left:150px;width:100px"/>'
      + '<svg id="neg-svg" width="100" height="30" style="margin-left:150px;display:block"><rect width="100" height="30"/></svg></div>');
    const ps = await auditar(page);
    expect(ps.some((p) => /neg-input/.test(p.seletor) && p.regra === 'recortado'), JSON.stringify(ps)).toBe(true);
    expect(ps.some((p) => /neg-svg/.test(p.seletor) && p.regra === 'recortado'), JSON.stringify(ps)).toBe(true);
  });

  test('data-auditoria-ignorar com motivo isenta o recorte; sem motivo não', async ({ page }) => {
    await abrir(page);
    await injetar(page, 'section.overflow-y-auto',
      '<div style="width:200px;overflow:hidden"><div id="com-motivo" data-auditoria-ignorar="deslizante decorativo" style="margin-left:150px;width:100px;height:20px"></div></div>');
    expect(await auditar(page)).toEqual([]);
    await page.evaluate(() => document.getElementById('com-motivo')!.setAttribute('data-auditoria-ignorar', ''));
    const ps = await auditar(page);
    expect(ps.some((p) => p.regra === "ignorar-sem-motivo"), JSON.stringify(ps)).toBe(true);
  });
});

test.describe('layout · testes da própria auditoria (positivos)', () => {
  test('contêiner rolável horizontal intencional NÃO falha (data-scroll-x e overflow-x-auto)', async ({ page }) => {
    await abrir(page);
    await injetar(page, 'section.overflow-y-auto',
      '<div data-scroll-x class="overflow-x-auto" style="width:100%"><table style="width:900px"><tr><td><button style="width:300px">A</button></td><td>B</td></tr></table></div>'
      + '<div class="overflow-x-auto" style="width:100%"><div style="width:800px;height:20px"><button style="width:700px;height:30px">Largo, mas rola</button></div></div>');
    expect(await auditar(page)).toEqual([]);
  });
});
