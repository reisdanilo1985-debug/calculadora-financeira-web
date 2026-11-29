import { test, expect, type Page } from '@playwright/test';

/** Mesmo mock de tela cheia da etapa 12: o toque de entrada precisa da API. */
const MOCK_OK = () => {
  const w = window as unknown as { __fs: { calls: string[] } };
  w.__fs = { calls: [] };
  let el: Element | null = null;
  Object.defineProperty(document, 'fullscreenElement', { get: () => el, configurable: true });
  Element.prototype.requestFullscreen = function () { w.__fs.calls.push('fs'); el = document.documentElement; return Promise.resolve(); };
  document.exitFullscreen = () => { w.__fs.calls.push('exit'); el = null; return Promise.resolve(); };
  const o = screen.orientation as unknown as Record<string, unknown>;
  o.lock = async (t: string) => { w.__fs.calls.push('lock:' + t); };
  o.unlock = () => { w.__fs.calls.push('unlock'); };
};

const MOCK_VIB = () => {
  const w = window as unknown as { __vib: unknown[] };
  w.__vib = [];
  navigator.vibrate = (p: unknown) => { w.__vib.push(p); return true; };
};

test.describe('Etapa 14 · toque (tátil + realce verde)', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(MOCK_OK);
    await page.addInitScript(MOCK_VIB);
    await page.route(/\/api\/.*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  });

  async function entrar(page: Page) {
    await page.goto('/#/app/hp12c');
    await page.getByRole('button', { name: /Entrar em modo 12C/ }).tap();
    await expect(page.locator('[data-hp12c]')).toBeVisible();
    // O botão "Entrar em modo 12C" (Button padrão) também é tátil; zera o mock
    // para as asserções abaixo medirem só o gesto na tecla 12C.
    await page.evaluate(() => { (window as unknown as { __vib: unknown[] }).__vib = []; });
  }

  test('pointerdown: tenta vibrar 25 ms, realce verde na hora, visor atualiza sem espera, click não duplica', async ({ page }) => {
    await entrar(page);
    const tecla7 = page.locator('[data-tecla="7"]');
    await tecla7.dispatchEvent('pointerdown', { button: 0 });
    // entrada imediata (não espera o fade de 200 ms)
    await expect(page.getByTestId('hp12c-visor')).toHaveText('7');
    const vib = await page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib);
    expect(vib).toEqual([25]);
    await expect(tecla7).toHaveClass(/hp-toque/);
    const verde = await tecla7.locator('.hp-tecla-face').evaluate((el) => {
      const o = getComputedStyle(el, '::after');
      return { opacity: o.opacity, bg: o.backgroundColor };
    });
    expect(Number(verde.opacity)).toBeGreaterThan(0);
    const m = verde.bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    expect(m, `fundo ${verde.bg}`).toBeTruthy();
    expect(Number(m![2]), `não parece verde: ${verde.bg}`).toBeGreaterThan(Number(m![1]));
    // o click nativo que vem depois do pointerdown não pode registrar de novo
    await tecla7.dispatchEvent('click');
    await expect(page.getByTestId('hp12c-visor')).toHaveText('7');
    const vib2 = await page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib);
    expect(vib2).toEqual([25]);
  });

  test('toque real (tap) em Chromium mobile emulado dispara vibrate(25)', async ({ page }) => {
    // .tap() gera um gesto confiável (pointerdown → pointerup). No Chrome Android o
    // vibrate só é aceito após ativação; o app tenta no pointerdown e, se falhar, no pointerup.
    await entrar(page);
    const tecla7 = page.locator('[data-tecla="7"]');
    await tecla7.tap();
    await expect(page.getByTestId('hp12c-visor')).toHaveText('7');
    const vib = await page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib);
    expect(vib.length, `vibrate não disparou no tap: ${JSON.stringify(vib)}`).toBeGreaterThanOrEqual(1);
    expect(vib[0]).toBe(25);
    // um toque = uma vibração (o retry do pointerup não duplica se o pointerdown já vingou)
    expect(vib.filter((x) => x === 25).length).toBe(1);
  });
});
