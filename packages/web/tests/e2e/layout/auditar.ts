import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';
import type { Tela } from './telas';
import { mockarApi, AGORA } from './mocks';

/** Peças compartilhadas pela auditoria de layout e pelos testes da própria auditoria. */

const AQUI = dirname(fileURLToPath(import.meta.url));
export const AUDITAR = `(${readFileSync(join(AQUI, 'auditoria.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '').trim().replace(/;$/, '')})`;

/**
 * ALLOWLIST — exceções legítimas, cada uma com o motivo. Formato: regra ('*' = todas) + seletor CSS
 * (casa com o elemento ou um ancestral dele). Manter curta: toda entrada nova passa por revisão (REVIEW.md).
 */
export const ALLOWLIST: { regra: string; seletor: string; motivo: string }[] = [
  // O "pular para o conteúdo" fica fora da tela até receber foco (padrão de acessibilidade).
  { regra: '*', seletor: 'a[href="#conteudo"]', motivo: 'skip-link: invisível até o foco' },
  // Ticker de cotações: faixa em rolagem contínua (marquee) recortada de propósito pelo contêiner.
  { regra: 'recortado', seletor: '.animate-marquee', motivo: 'marquee do ticker: conteúdo triplicado passa por baixo do recorte' },
  // 12C: a .hp-tecla é só a área de toque transparente (min-width 44px, alvo de toque da P1-3); a face visível
  // (.hp-tecla-face) ocupa 72% e cabe na caixa. Em 360–390px a coluna da direita passa 4px da .hp-caixa só na área vazia.
  { regra: 'recortado', seletor: '.hp-tecla', motivo: 'área de toque transparente de 44px; a face visível (72%) cabe no recorte da 12C' },
];

/** Tela cheia/vibração simuladas (a 12C pede tela cheia ao abrir no celular). */
export const SIMULAR_APARELHO = () => {
  let el: Element | null = null;
  Object.defineProperty(document, 'fullscreenElement', { get: () => el, configurable: true });
  Element.prototype.requestFullscreen = function () { el = document.documentElement; return Promise.resolve(); };
  document.exitFullscreen = () => { el = null; return Promise.resolve(); };
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  if (o) o.lock = () => Promise.resolve();
  (navigator as Navigator & { vibrate: (p: unknown) => boolean }).vibrate = () => true;
};

export async function estabilizar(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const finitas = document.getAnimations().filter((a) => {
      const t = a.effect?.getComputedTiming();
      return t && t.iterations !== Infinity && a.playState === 'running';
    });
    await Promise.race([Promise.all(finitas.map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 2500))]);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
}

export interface Problema { regra: string; seletor: string; texto: string; medidas: string }

export async function abrirTela(page: Page, tela: Tela) {
  await page.clock.setFixedTime(AGORA);
  await page.addInitScript(SIMULAR_APARELHO);
  await mockarApi(page, tela.mocks);
  if (tela.antes) await tela.antes(page);
  await page.goto(tela.aba === 'landing' ? '/#/' : `/#/app/${tela.aba}`);
  if (tela.aba === 'landing') await expect(page.locator('h1').first()).toBeVisible();
  else await expect(page.locator('main h1')).toBeAttached();
  await page.waitForLoadState('networkidle');
  if (tela.preparar) await tela.preparar(page);
  await estabilizar(page);
}


/** Roda a auditoria no estado atual da página. */
export async function auditar(page: Page, allowlist = ALLOWLIST): Promise<Problema[]> {
  return (await page.evaluate(`${AUDITAR}(${JSON.stringify(allowlist)})`)) as Problema[];
}
