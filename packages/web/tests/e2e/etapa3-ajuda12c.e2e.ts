import { test, expect, type Page } from '@playwright/test';

/** Ajuda da 12C: busca, detalhe passo a passo e "Executar exemplo" (anima as teclas e termina no resultado esperado). */
const apiVazia = async (page: Page) => {
  await page.route(/\/api\/.*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
};
const tecla = (page: Page, id: string) => page.locator(`[data-tecla="${id}"]`);
const visor = (page: Page) => page.getByTestId('hp12c-visor');
const dialogo = (page: Page) => page.getByRole('dialog', { name: 'Como usar a 12C' });
const MOCK_VIB = () => {
  const w = window as unknown as { __vib: unknown[] };
  w.__vib = [];
  navigator.vibrate = (p: unknown) => { w.__vib.push(p); return true; };
};

async function abrirAjuda(page: Page, tocar: boolean) {
  const b = page.getByRole('button', { name: 'Ajuda da 12C' });
  if (tocar) await b.tap(); else await b.click();
  await expect(dialogo(page)).toBeVisible();
}
async function buscar(page: Page, termo: string) {
  const campo = page.getByRole('searchbox', { name: 'Buscar cálculo ou problema' });
  await campo.fill(termo);
}

test.describe('Ajuda 12C · paisagem 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(MOCK_VIB);
    await apiVazia(page);
    await page.goto('/#/app/hp12c');
    await page.getByRole('button', { name: /Entrar em modo 12C/ }).tap();
    await expect(page.locator('[data-hp12c]')).toBeVisible();
  });

  test('busca sem acento (tir, amortizacao, vpl): lista por categoria, detalhe com passos e resultado; Esc fecha sem limpar o visor', async ({ page }) => {
    await tecla(page, '4').tap(); await tecla(page, '2').tap();
    await abrirAjuda(page, true);
    const d = dialogo(page);
    await expect(d.getByPlaceholder('financiamento, TIR, amortização…')).toBeVisible();
    await expect(d.locator('[data-ajuda-item]').first()).toBeVisible(); // catálogo carregado sob demanda
    expect(await d.locator('[data-ajuda-item]').count()).toBeGreaterThanOrEqual(30);
    await expect(d.locator('[data-ajuda-grupo]')).toHaveCount(10);

    await buscar(page, 'tir');
    await expect(d.locator('[data-ajuda-item="flx-tir"]')).toBeVisible();
    await expect(d.locator('[data-ajuda-grupo] h3')).toContainText(['Fluxo de caixa (VPL/TIR)']);

    await buscar(page, 'amortizacao');
    await expect(d.locator('[data-ajuda-item="amo-primeiro-ano"]')).toBeVisible();
    await buscar(page, 'vpl');
    await expect(d.locator('[data-ajuda-item="flx-vpl"]')).toBeVisible();

    await d.locator('[data-ajuda-item="flx-vpl"]').tap();
    const det = d.locator('[data-ajuda-detalhe="flx-vpl"]');
    await expect(det).toBeVisible();
    expect(await det.locator('[data-ajuda-passo]').count()).toBeGreaterThan(2);
    await expect(det.locator('[data-ajuda-resultado]')).toContainText('Resultado esperado');
    await expect(det.getByRole('button', { name: 'Executar exemplo' })).toBeVisible();
    const alvo = (await det.getByRole('button', { name: 'Executar exemplo' }).boundingBox())!;
    expect(alvo.height).toBeGreaterThanOrEqual(44);

    await expect(d).toHaveCSS('pointer-events', 'auto');
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
    await expect(visor(page)).toHaveText('42'); // Esc fecha a ajuda e não vira CLx
  });

  test('estado vazio honesto: termo inexistente e função "em breve"', async ({ page }) => {
    await abrirAjuda(page, true);
    const d = dialogo(page);
    await buscar(page, 'zzzxyz');
    await expect(d.locator('[data-ajuda-vazio]')).toContainText('Nenhum cálculo encontrado');
    await buscar(page, 'price');
    await expect(d.locator('[data-ajuda-vazio]')).toContainText('em breve');
    await expect(d.locator('[data-ajuda-item]')).toHaveCount(0);
  });

  test('Executar exemplo: a ajuda se recolhe, as teclas acendem, o visor termina no resultado e o toque manual continua; sem háptico na animação', async ({ page }) => {
    await abrirAjuda(page, true);
    const d = dialogo(page);
    await buscar(page, 'prestacao');
    await d.locator('[data-ajuda-item="fin-prestacao"]').tap();
    const vib = () => page.evaluate(() => (window as unknown as { __vib: unknown[] }).__vib.length);
    await d.getByRole('button', { name: 'Executar exemplo' }).tap();
    const vibAntes = await vib(); // o próprio toque no botão já pode vibrar; a animação não
    await expect(d).toHaveCount(0); // recolhida: teclas e visor à vista
    const chip = page.locator('[data-hp-exec]');
    await expect(chip).toHaveAttribute('data-hp-exec', 'rodando');
    // o realce verde aparece em alguma tecla durante a animação
    await page.waitForFunction(() => !!document.querySelector('.hp-tecla.hp-toque'), undefined, { timeout: 5000 });
    await expect(chip).toHaveAttribute('data-hp-exec', 'pronto', { timeout: 40_000 });
    await expect(visor(page)).toHaveText('-523,99');
    expect(await vib()).toBe(vibAntes);
    // toque manual depois da animação segue funcionando (e vibra)
    await tecla(page, '7').tap();
    await expect(visor(page)).toHaveText('7');
    expect(await vib()).toBeGreaterThan(vibAntes);
    // "Voltar à ajuda" reabre no mesmo item
    await page.getByRole('button', { name: 'Voltar à ajuda' }).tap();
    await expect(dialogo(page).locator('[data-ajuda-detalhe="fin-prestacao"]')).toBeVisible();
  });

  test('Parar interrompe sem timer solto; Esc durante o exemplo só o interrompe (não limpa nem fecha a 12C)', async ({ page }) => {
    await abrirAjuda(page, true);
    const d = dialogo(page);
    await d.locator('[data-ajuda-item="flx-tir"]').tap();
    await d.getByRole('button', { name: 'Executar exemplo' }).tap();
    const chip = page.locator('[data-hp-exec]');
    await expect(chip).toHaveAttribute('data-hp-exec', 'rodando');
    await page.getByRole('button', { name: 'Parar o exemplo' }).tap();
    await expect(chip).toHaveCount(0);
    const antes = await visor(page).textContent();
    await page.waitForTimeout(900);
    expect(await visor(page).textContent()).toBe(antes); // nada mais é apertado
    expect(await page.locator('.hp-tecla.hp-toque').count()).toBe(0);

    // Esc no meio do exemplo
    await abrirAjuda(page, true);
    await expect(dialogo(page).locator('[data-ajuda-detalhe="flx-tir"]')).toBeVisible();
    await dialogo(page).getByRole('button', { name: 'Executar exemplo' }).tap();
    await expect(chip).toHaveAttribute('data-hp-exec', 'rodando');
    await page.keyboard.press('Escape');
    await expect(chip).toHaveCount(0);
    await expect(page.locator('[data-hp12c]')).toBeVisible();
  });

  test('prefers-reduced-motion: aplica as teclas de uma vez e já mostra o resultado', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirAjuda(page, true);
    const d = dialogo(page);
    await d.locator('[data-ajuda-item="fin-prazo"]').tap();
    await d.getByRole('button', { name: 'Executar exemplo' }).tap();
    await expect(page.locator('[data-hp-exec]')).toHaveAttribute('data-hp-exec', 'pronto', { timeout: 3000 });
    await expect(visor(page)).toHaveText('328,00');
  });

  test('chip do exemplo não cobre teclas e tem alvos ≥ 44 px', async ({ page }) => {
    await abrirAjuda(page, true);
    const d = dialogo(page);
    await d.locator('[data-ajuda-item="fin-prazo"]').tap();
    await d.getByRole('button', { name: 'Executar exemplo' }).tap();
    const chip = page.locator('[data-hp-exec]');
    await expect(chip).toBeVisible();
    const c = (await chip.boundingBox())!;
    const bt = (await page.getByRole('button', { name: 'Parar o exemplo' }).boundingBox())!;
    expect(bt.height).toBeGreaterThanOrEqual(44);
    const teclado = (await page.locator('.hp-teclado').boundingBox())!;
    expect(c.y + c.height).toBeLessThanOrEqual(teclado.y + 1);
    await page.screenshot({ path: '/tmp/ajuda12c-exec-844.png' });
  });
});

test.describe('Ajuda 12C · desktop 1440', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1440, height: 900 } });
  test('modal: buscar, executar e ver o resultado com a calculadora à vista', async ({ page }) => {
    await apiVazia(page);
    await page.goto('/#/app/hp12c');
    await page.getByRole('button', { name: /Abrir a calculadora 12C/ }).click();
    await abrirAjuda(page, false);
    const d = dialogo(page);
    await buscar(page, 'taxa de poupança');
    await buscar(page, 'tir');
    await d.locator('[data-ajuda-item="flx-tir"]').click();
    await page.screenshot({ path: '/tmp/ajuda12c-detalhe-1440.png' });
    await d.getByRole('button', { name: 'Executar exemplo' }).click();
    await expect(d).toHaveCount(0);
    await expect(page.locator('[data-hp-exec]')).toHaveAttribute('data-hp-exec', 'pronto', { timeout: 60_000 });
    await expect(visor(page)).toHaveText(/^[\d.,-]+$/);
    await page.screenshot({ path: '/tmp/ajuda12c-exec-1440.png' });
  });
});
