import { test, expect } from '@playwright/test';

/** Etapa 4 (desktop, mouse): relevo em toda a app, nav compacta sem estourar, verde no clique, sem vibrar. */
test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 900 } });

for (const w of [1024, 1280, 1440]) {
  test(`nav desktop em ${w}px: teclas com relevo, sem estourar o cabeçalho`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/#/app/calculadora');
    const nav = page.getByRole('navigation', { name: 'Seções' });
    const itens = nav.locator('button.botao-tatil');
    await expect(itens.first()).toBeVisible();
    expect(await itens.count()).toBeGreaterThanOrEqual(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const caixa = await nav.boundingBox();
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(w);
    const atual = nav.locator('[aria-current="page"]');
    expect(await atual.evaluate((e) => getComputedStyle(e).color)).toBe('rgb(26, 17, 0)');
    // fundo âmbar de verdade (antes o teste só olhava o texto e passou com fundo escuro)
    const fundo = await atual.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, img: c.backgroundImage, borda: c.borderTopColor }; });
    expect(fundo.bg).toMatch(/^rgb\(255, 1[67]\d, (3\d|4\d)\)$/);
    expect(fundo.img).toContain('linear-gradient');
    expect(fundo.borda).toBe(fundo.bg);
    expect(await itens.first().evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
  });
}

test('clique do mouse: realce verde sem vibrar; afunda no :active; Button tem relevo', async ({ page }) => {
  await page.addInitScript(() => { (window as any).__vib = []; (navigator as any).vibrate = (p: unknown) => { (window as any).__vib.push(p); return true; }; });
  await page.goto('/#/app/calculadora');
  const calc = page.getByRole('button', { name: 'Calcular', exact: true });
  expect(await calc.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
  const nav = page.getByRole('navigation', { name: 'Seções' }).locator('button').nth(1);
  await nav.hover();
  await page.mouse.down();
  expect(await nav.evaluate((e) => e.classList.contains('hp-toque'))).toBe(true);
  expect(await nav.evaluate((e) => Number(getComputedStyle(e, '::before').opacity))).toBeGreaterThan(0);
  expect(await nav.evaluate((e) => getComputedStyle(e).transform)).not.toBe('none'); // afundou
  await page.mouse.up();
  expect(await page.evaluate(() => (window as any).__vib)).toEqual([]);
});
