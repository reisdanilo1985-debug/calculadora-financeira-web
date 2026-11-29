import { test, expect, type Page } from '@playwright/test';

/** Etapa 3 (390x844, touch): realce verde + háptico 25 ms no pointerdown (retry no pointerup), sem repetir no click. */
async function mockVibrate(page: Page) {
  await page.addInitScript(() => { (window as any).__vib = []; (navigator as any).vibrate = (p: unknown) => { (window as any).__vib.push(p); return true; }; });
}
const vib = (page: Page): Promise<unknown[]> => page.evaluate(() => (window as any).__vib);
const pointerdown = (loc: ReturnType<Page['locator']>) =>
  loc.evaluate((e) => { e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerType: 'touch', isPrimary: true })); });

test('tecla de tese: pointerdown seleciona, vibra 25, realça verde; click não repete', async ({ page }) => {
  await mockVibrate(page);
  await page.goto('/#/app/calculadora');
  const tecla = page.getByRole('button', { name: /Carência/ }).first();
  await tecla.scrollIntoViewIfNeeded();
  // click nativo completo (pointerdown + pointerup + click) via toque
  await tecla.tap();
  expect(await vib(page)).toEqual([25]);
  await expect(tecla).toHaveAttribute('aria-pressed', 'true');
  // realce: logo após o pointerdown, ::after verde
  await page.evaluate(() => { (window as any).__vib.length = 0; });
  await tecla.evaluate((e) => {
    e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'touch', isPrimary: true }));
  });
  const o = await tecla.evaluate((e) => {
    const s = getComputedStyle(e, '::after');
    return { cls: e.classList.contains('hp-toque'), op: Number(s.opacity), bg: s.backgroundColor };
  });
  expect(o.cls).toBe(true);
  expect(o.op).toBeGreaterThan(0);
  const [r, g] = o.bg.match(/[\d.]+/g)!.map(Number);
  expect(g).toBeGreaterThan(r);
  expect(await vib(page)).toEqual([25]);
  await tecla.evaluate((e) => (e as HTMLElement).click()); // click nativo seguinte
  expect(await vib(page)).toEqual([25]);
  await expect(tecla).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => tecla.evaluate((e) => e.classList.contains('hp-toque'))).toBe(false);
});

test('toque real (tap) em Chromium mobile emulado dispara vibrate(25)', async ({ page }) => {
  // .tap() gera um gesto confiável (pointerdown → pointerup). No Chrome Android o
  // vibrate só é aceito após ativação; o app tenta no pointerdown e, se falhar, no pointerup.
  await mockVibrate(page);
  await page.goto('/#/app/calculadora');
  const tecla = page.getByRole('button', { name: /Carência/ }).first();
  await tecla.scrollIntoViewIfNeeded();
  await tecla.tap();
  await expect(tecla).toHaveAttribute('aria-pressed', 'true');
  const v = await vib(page);
  expect(v.length, `vibrate não disparou no tap: ${JSON.stringify(v)}`).toBeGreaterThanOrEqual(1);
  expect(v[0]).toBe(25);
  // um toque = uma vibração (o retry do pointerup não duplica se o pointerdown já vingou)
  expect(v.filter((x) => x === 25).length).toBe(1);
});

test('mouse fino não vibra, mas toque em Calcular e na barra inferior vibram 25', async ({ page }) => {
  await mockVibrate(page);
  await page.goto('/#/app/calculadora');
  const calc = page.getByRole('button', { name: 'Calcular', exact: true });
  await calc.evaluate((e) => { e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse', isPrimary: true })); });
  expect(await vib(page)).toEqual([]);
  await pointerdown(calc);
  expect(await vib(page)).toEqual([25]);
  expect(await calc.evaluate((e) => e.classList.contains('hp-toque'))).toBe(true);
  const nav = page.locator('[data-bottom-nav] button').first();
  await pointerdown(nav);
  expect(await vib(page)).toEqual([25, 25]);
  expect(await nav.evaluate((e) => Number(getComputedStyle(e, '::before').opacity))).toBeGreaterThan(0);
});
