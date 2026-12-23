import { test, expect, type Page } from '@playwright/test';

/** Etapa 5 (390x844): histórico local, compartilhar (Web Share e fallback copiar), link no hash e todas as abas. */
const sem = async (page: Page) => {
  await page.route(/\/api\/(?!calcular).*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
};

/** Price 100k / 1% a.m. / 360 parcelas: calcula no aparelho (sem API). */
async function calcularPrice(page: Page, principal = '100000') {
  await sem(page);
  await page.goto('/#/app/calculadora');
  await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
  await page.getByLabel('Principal', { exact: true }).fill(principal);
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
  await page.getByLabel('Taxa de remuneração').fill('1');
  await page.getByRole('button', { name: 'a.m.', exact: true }).click();
  await page.getByLabel('Número de parcelas').fill('360');
  await page.getByRole('button', { name: 'Price' }).last().click();
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  await expect(page.locator('[data-resultado]')).toBeVisible();
}

test.describe('Etapa 5: histórico', () => {
  test('calcular → histórico → reabrir → duplicar → apagar → limpar', async ({ page }) => {
    await calcularPrice(page);
    await page.getByTestId('abrir-historico').click();
    const itens = page.getByTestId('historico-item');
    await expect(itens).toHaveCount(1);
    await expect(page.getByTestId('historico')).toContainText('só neste aparelho');
    await expect(itens.first()).toContainText('Total pago');
    await page.keyboard.press('Escape');

    // limpa o formulário e o resultado; reabrir preenche e mostra o resultado de novo
    await page.getByRole('button', { name: 'Limpar' }).click();
    await page.getByTestId('abrir-historico').click();
    await page.getByTestId('historico-reabrir').first().click();
    await expect(page.locator('[data-resultado]')).toBeVisible();
    await expect(page.getByLabel('Principal', { exact: true })).toHaveValue(/100\.000/);
    await expect(page.locator('[data-resultado]').getByText(/370\.300,53/).first()).toBeVisible();
    // recalcular a mesma entrada não duplica
    await page.getByTestId('abrir-historico').click();
    await expect(page.getByTestId('historico-item')).toHaveCount(1);
    await page.keyboard.press('Escape');

    // duplicar: só preenche (sem resultado), para editar
    await page.getByRole('button', { name: 'Limpar' }).click();
    await page.getByTestId('abrir-historico').click();
    await page.getByTestId('historico-duplicar').first().click();
    await expect(page.getByLabel('Principal', { exact: true })).toHaveValue(/100\.000/);
    await expect(page.locator('[data-resultado]')).toHaveCount(0);

    // segundo cálculo, apagar um, limpar tudo
    await page.getByLabel('Principal', { exact: true }).fill('50000');
    await page.getByRole('button', { name: 'Calcular', exact: true }).click();
    await expect(page.locator('[data-resultado]')).toBeVisible();
    await page.getByTestId('abrir-historico').click();
    await expect(page.getByTestId('historico-item')).toHaveCount(2);
    await page.getByTestId('historico-apagar').first().click();
    await expect(page.getByTestId('historico-item')).toHaveCount(1);
    await page.getByTestId('historico-limpar').click();
    await page.getByTestId('historico-limpar-confirmar').click();
    await expect(page.getByTestId('historico-vazio')).toBeVisible();
  });

  test('persiste ao recarregar e não usa rede (IndexedDB local)', async ({ page }) => {
    await calcularPrice(page);
    // o salvamento é assíncrono (não atrasa o resultado): espera a gravação antes de recarregar
    // (com 15 s: no CI, desenhar as 360 parcelas às vezes segura a página por mais de 5 s)
    await expect(page.getByTestId('historico-contagem')).toHaveText('(1)', { timeout: 15_000 });
    const externas: string[] = [];
    page.on('request', r => { if (!/localhost/.test(r.url()) && !r.url().startsWith('data:')) externas.push(r.url()); });
    await page.reload();
    await page.getByTestId('abrir-historico').click();
    await expect(page.getByTestId('historico-item')).toHaveCount(1);
    expect(externas).toEqual([]);
  });

  test('sem overflow nem erro de console com histórico aberto', async ({ page }) => {
    const erros: string[] = [];
    page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
    page.on('pageerror', e => erros.push(String(e)));
    await calcularPrice(page);
    await page.getByTestId('abrir-historico').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(erros).toEqual([]);
  });
});

test.describe('Etapa 5: compartilhar', () => {
  test('Web Share: mostra o que será compartilhado e envia texto + link', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).__share = null;
      navigator.share = async (d: ShareData) => { (window as any).__share = d; };
    });
    await calcularPrice(page);
    await page.getByTestId('abrir-compartilhar').click();
    const previa = page.getByTestId('compartilhar-previa');
    await expect(previa).toContainText('Entradas');
    await expect(previa).toContainText('Total pago');
    await expect(previa).toContainText('versão do app');
    await expect(previa).toContainText('R$ 100.000,00'); // valores realmente compartilhados
    await expect(page.getByTestId('compartilhar')).toContainText('podem ser sensíveis');
    await page.getByTestId('compartilhar-enviar').click();
    const d = await page.evaluate(() => (window as any).__share);
    expect(d.url).toMatch(/#\/app\/calculadora\?/);
    expect(d.text).toContain('Total pago');
    expect(d.text).toContain('Versão do app');
    await expect(page.getByTestId('compartilhar-aviso')).toHaveText('Compartilhado.');
  });

  test('fallback: sem navigator.share só há copiar resumo', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => { (navigator as any).share = undefined; });
    await calcularPrice(page);
    await page.getByTestId('abrir-compartilhar').click();
    await expect(page.getByTestId('compartilhar-enviar')).toHaveCount(0);
    await page.getByTestId('compartilhar-copiar').click();
    await expect(page.getByTestId('compartilhar-aviso')).toHaveText('Resumo copiado.');
    const texto = await page.evaluate(() => navigator.clipboard.readText());
    expect(texto).toContain('Total pago');
    expect(texto).toMatch(/#\/app\/calculadora\?/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('o link PREENCHE as entradas (sem calcular) e o cálculo exige clique; entrada adulterada abre normal', async ({ page, browser }) => {
    await page.addInitScript(() => { (window as any).__share = null; navigator.share = async (d: ShareData) => { (window as any).__share = d; }; });
    await calcularPrice(page);
    await page.getByTestId('abrir-compartilhar').click();
    await page.getByTestId('compartilhar-enviar').click();
    const url: string = (await page.evaluate(() => (window as any).__share)).url;

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'pt-BR', serviceWorkers: 'block' });
    const p2 = await ctx.newPage();
    await sem(p2);
    // contagem de cálculos: abrir o link NÃO calcula (item 8 da revisão); só preenche
    await p2.addInitScript(() => { (window as any).__calculos = 0; window.addEventListener('calculo:local', () => { (window as any).__calculos++; }); });
    let posts = 0;
    p2.on('request', (r) => { if (r.method() === 'POST' && /\/api\/calcular/.test(r.url())) posts++; });
    await p2.goto(url);
    await expect(p2.getByTestId('aviso-link')).toBeVisible();
    await expect(p2.getByLabel('Principal', { exact: true })).toHaveValue(/100\.000/);
    await expect(p2.locator('[data-resultado]')).toHaveCount(0);
    expect(await p2.evaluate(() => (window as any).__calculos)).toBe(0);
    // o fragmento sai do endereço e do histórico de navegação (replaceState)
    await expect.poll(() => p2.evaluate(() => location.hash)).toBe('#/app/calculadora');
    // clique explícito em Calcular → resultado
    await p2.getByRole('button', { name: 'Calcular', exact: true }).click();
    await expect(p2.locator('[data-resultado]')).toBeVisible();
    await expect(p2.locator('[data-resultado]').getByText(/370\.300,53/).first()).toBeVisible();
    expect(posts).toBe(0); // Fluxo Completo calcula no aparelho
    const p3 = await ctx.newPage();
    await sem(p3);
    await p3.goto('/#/app/calculadora?s=1&v=1&d=%40%40%40');
    await expect(p3.locator('main h1')).toHaveText('Calculadora de correção');
    await expect(p3.locator('[data-resultado]')).toHaveCount(0);
    await ctx.close();
  });
});

const ABAS = ['calculadora', 'comparador', 'cambio', 'ptax', 'tesouraria', 'contabil', 'opcoes', 'wacc', 'aposentadoria', 'indices'];
test.describe('Etapa 5: nenhuma aba regride (390)', () => {
  for (const aba of ABAS) {
    test(`${aba}: sem overflow e sem erro de console`, async ({ page }) => {
      const erros: string[] = [];
      page.on('console', m => { if (m.type() === 'error') erros.push(m.text()); });
      page.on('pageerror', e => erros.push(String(e)));
      if (!['tesouraria', 'wacc'].includes(aba)) await sem(page);
      await page.goto(`/#/app/${aba}`);
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(erros.filter(e => !/Failed to load resource/.test(e))).toEqual([]);
    });
  }
});
