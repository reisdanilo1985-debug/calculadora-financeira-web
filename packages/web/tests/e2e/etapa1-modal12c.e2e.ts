import { test, expect } from '@playwright/test';

/** 12C no desktop (ponteiro fino): modal centralizado ≈ 20% da viewport, proporção HP real, fundo escurecido. */
test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 900 } });

const TAMANHOS = [{ w: 1440, h: 900 }, { w: 1920, h: 1080 }, { w: 1280, h: 720 }];

async function abrir(page: import('@playwright/test').Page) {
  await page.goto('/#/app/hp12c');
  await page.getByRole('button', { name: /Abrir a calculadora 12C/ }).click();
  await expect(page.locator('[data-hp12c]')).toBeVisible();
}

for (const { w, h } of TAMANHOS) {
  test(`12C modal em ${w}×${h}: centrada, ~45% da largura, ~20% da área, fundo escuro, legenda f ≥ 10px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await abrir(page);
    const caixa = (await page.locator('.hp-caixa').boundingBox())!;
    expect(caixa.width / w).toBeGreaterThan(0.4);
    expect(caixa.width / w).toBeLessThan(0.52);
    expect(caixa.width / caixa.height).toBeGreaterThan(1.55);
    expect(caixa.width / caixa.height).toBeLessThan(1.75);
    const area = (caixa.width * caixa.height) / (w * h);
    expect(area).toBeGreaterThan(0.15);
    expect(area).toBeLessThan(0.28);
    expect(Math.abs(caixa.x + caixa.width / 2 - w / 2)).toBeLessThan(2);
    expect(Math.abs(caixa.y + caixa.height / 2 - h / 2)).toBeLessThan(2);
    const fundo = await page.locator('[data-hp12c]').evaluate((e) => getComputedStyle(e).backgroundColor);
    const alfa = Number(/rgba\(.*,\s*([\d.]+)\)/.exec(fundo)?.[1] ?? 1);
    expect(alfa).toBeGreaterThan(0.5);
    expect(alfa).toBeLessThan(1);
    const fontes = await page.locator('.hp-leg-f').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    expect(Math.min(...fontes)).toBeGreaterThanOrEqual(10);
    await expect(page.locator('button[data-tecla]')).toHaveCount(39);
    for (const t of await page.locator('button[data-tecla]').all()) {
      const b = (await t.boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(43.5);
      expect(b.height).toBeGreaterThanOrEqual(43.5);
    }
  });
}

test('1024×768 com mouse: piso de largura mantém legendas legíveis e a caixa cabe na tela', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await abrir(page);
  const caixa = (await page.locator('.hp-caixa').boundingBox())!;
  expect(caixa.width).toBeGreaterThanOrEqual(599);
  expect(caixa.x).toBeGreaterThanOrEqual(0);
  const fontes = await page.locator('.hp-leg-f').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  expect(Math.min(...fontes)).toBeGreaterThanOrEqual(10);
});

test('fecha no X e no Esc; Esc com a ajuda aberta só fecha a ajuda', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Sair da 12C' }).click();
  await expect(page.locator('[data-hp12c]')).toHaveCount(0);
  // reabre pela aba do menu: no desktop abre direto o modal, sem tela cheia
  await page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name: 'Calculadora 12C' }).click();
  await expect(page.locator('[data-hp12c]')).toBeVisible();
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-hp12c]')).toHaveCount(0);
  // ajuda: 1º Esc fecha a ajuda, 2º fecha o modal; nenhum vira CLx
  await page.getByRole('navigation', { name: 'Seções' }).getByRole('button', { name: 'Calculadora 12C' }).click();
  await expect(page.locator('[data-hp12c]')).toBeVisible();
  await page.keyboard.type('7');
  await page.getByRole('button', { name: 'Ajuda da 12C' }).click();
  await expect(page.getByRole('dialog', { name: 'Como usar a 12C' })).toBeVisible();
  // Radix só trata o Esc depois do 2º render da camada (mesmo cuidado da etapa12)
  await expect(page.getByRole('dialog', { name: 'Como usar a 12C' })).toHaveCSS('pointer-events', 'auto');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Como usar a 12C' })).toHaveCount(0);
  await expect(page.locator('[data-hp12c]')).toBeVisible();
  await expect(page.getByTestId('hp12c-visor')).toContainText('7');
  await page.waitForTimeout(50);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-hp12c]')).toHaveCount(0);
});

test('teclado físico com o modal aberto: 2 ENTER 3 + → 5', async ({ page }) => {
  await abrir(page);
  await page.keyboard.press('Backspace');
  await page.keyboard.type('2');
  await page.keyboard.press('Enter');
  await page.keyboard.type('3+');
  await expect(page.getByTestId('hp12c-visor').locator('.sr-only')).toHaveText(/^5[.,]00$/);
});

test('clique no fundo escurecido fecha', async ({ page }) => {
  await abrir(page);
  await page.mouse.click(10, 10);
  await expect(page.locator('[data-hp12c]')).toHaveCount(0);
});
