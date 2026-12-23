import { test, expect, type Page } from '@playwright/test';

/** E2E das correções da revisão independente (5b): itens 2, 6 e 10. */
const sem = (page: Page) =>
  page.route(/\/api\/(?!calcular).*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
const calcular = (page: Page) => page.getByRole('button', { name: 'Calcular', exact: true }).click();

async function abrirFluxo(page: Page) {
  await sem(page);
  await page.goto('/#/app/calculadora');
  await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
}
async function fluxoValido(page: Page) {
  await page.getByLabel('Principal', { exact: true }).fill('100000');
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
  await page.getByLabel('Taxa de remuneração').fill('12');
  await page.getByLabel('Número de parcelas').fill('12');
}

test.describe('item 2: entrada inválida nunca vira zero', () => {
  test('taxa de remuneração "12x" bloqueia o cálculo (nada é enviado ao motor)', async ({ page }) => {
    await abrirFluxo(page);
    await fluxoValido(page);
    await page.getByLabel('Taxa de remuneração').fill('12x');
    let calculou = false;
    await page.exposeFunction('__marcou', () => { calculou = true; });
    await page.evaluate(() => window.addEventListener('calculo:local', () => (window as any).__marcou()));
    await calcular(page);
    await expect(page.getByRole('alert').filter({ hasText: /Taxa de remuneração/ })).toBeVisible();
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
    await expect(page.getByLabel('Taxa de remuneração')).toHaveAttribute('aria-invalid', 'true');
    expect(calculou).toBe(false);
    // corrigindo, calcula
    await page.getByLabel('Taxa de remuneração').fill('12');
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
  });

  test('duração da carência com texto bloqueia (não vira "sem carência")', async ({ page }) => {
    await abrirFluxo(page);
    await fluxoValido(page);
    await page.getByLabel(/carência/i).first().check().catch(async () => { await page.getByText(/carência/i).first().click(); });
    const campo = page.getByLabel(/Duração da carência|Meses de carência|carência.*(meses|períodos)/i).first();
    await campo.fill('abc');
    await calcular(page);
    await expect(page.getByRole('alert').filter({ hasText: /carência/i })).toBeVisible();
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
  });

  test('seção recolhida com campo inválido: envio bloqueado, seção reaberta e campo com foco/erro', async ({ page }) => {
    await sem(page);
    await page.goto('/#/app/calculadora');
    await page.getByRole('button', { name: /Indexador e Período/ }).first().waitFor();
    // Pré-fixada: a taxa está na seção "Indexador e Período"
    await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
    await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
    await page.getByRole('combobox', { name: 'Indexador' }).click();
    await page.getByRole('option', { name: /Pré-fixada/ }).click();
    await page.getByLabel('Taxa pré-fixada').fill('10x');
    await page.getByLabel('Taxa pré-fixada').press('Tab'); // blur antes: a mensagem de erro desloca o layout
    await page.getByRole('button', { name: /Montante e Spread/ }).click();
    await page.getByLabel('Valor', { exact: true }).fill('10000');
    // recolhe a seção com o erro
    await page.getByRole('button', { name: /Indexador e Período/ }).click();
    await expect(page.getByLabel('Taxa pré-fixada')).toHaveCount(0);
    await calcular(page);
    await expect(page.getByLabel('Taxa pré-fixada')).toBeVisible();
    await expect(page.getByLabel('Taxa pré-fixada')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByRole('alert').filter({ hasText: /Taxa pré-fixada/ })).toBeVisible();
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
  });
});

test.describe('item 6: invalidação e resultado desatualizado', () => {
  test('Limpar remove o resultado e a exportação/compartilhamento', async ({ page }) => {
    await abrirFluxo(page);
    await fluxoValido(page);
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    await page.getByRole('button', { name: /Limpar/ }).click();
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
    await expect(page.getByTestId('abrir-compartilhar')).toHaveCount(0);
  });

  test('editar uma entrada depois de calcular marca o resultado como desatualizado (sem exportar/compartilhar)', async ({ page }) => {
    await abrirFluxo(page);
    await fluxoValido(page);
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    await expect(page.getByTestId('resultado-obsoleto')).toHaveCount(0);
    await expect(page.getByTestId('abrir-compartilhar')).toBeVisible();
    await page.getByLabel('Número de parcelas').fill('24');
    await expect(page.getByTestId('resultado-obsoleto')).toBeVisible();
    await expect(page.getByTestId('abrir-compartilhar')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Excel|PDF/ })).toHaveCount(0);
    // voltar ao valor original reconcilia; recalcular também
    await calcular(page);
    await expect(page.getByTestId('resultado-obsoleto')).toHaveCount(0);
  });

  test('trocar o indexador com cálculo em andamento descarta a resposta tardia', async ({ page }) => {
    await sem(page);
    let liberar: () => void = () => undefined;
    const portao = new Promise<void>((ok) => { liberar = ok; });
    let recebida = false;
    await page.route('**/api/calcular*', async (r) => {
      recebida = true;
      await portao;
      await r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }).catch(() => undefined);
    });
    await page.goto('/#/app/calculadora');
    await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
    await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
    await page.getByRole('button', { name: /Montante e Spread/ }).click();
    await page.getByLabel('Valor', { exact: true }).fill('10000');
    await calcular(page);
    await expect.poll(() => recebida).toBe(true); // a requisição chegou ao servidor
    await page.getByRole('combobox', { name: 'Indexador' }).click();
    await page.getByRole('option', { name: 'IPCA', exact: true }).click();
    liberar(); // libera a resposta tardia só DEPOIS da troca
    await page.waitForTimeout(400);
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Calcular', exact: true })).toBeEnabled();
  });
});

test.describe('item 10: histórico entre abas', () => {
  test('apagar numa aba atualiza a outra; limpar não é desfeito', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'pt-BR', serviceWorkers: 'block' });
    const a = await ctx.newPage();
    const b = await ctx.newPage();
    await abrirFluxo(a);
    await fluxoValido(a);
    await calcular(a);
    await expect(a.locator('[data-resultado]')).toBeVisible();
    await sem(b);
    await b.goto('/#/app/calculadora');
    await b.getByTestId('abrir-historico').click();
    await expect(b.getByTestId('historico-apagar')).toHaveCount(1);
    // aba A calcula outra entrada: B (com o diálogo aberto) passa a listar 2
    await a.getByLabel('Número de parcelas').fill('24');
    await calcular(a);
    await expect(b.getByTestId('historico-apagar')).toHaveCount(2);
    // B limpa tudo: A, ao abrir o histórico, vê vazio
    await b.getByTestId('historico-limpar').click();
    await b.getByTestId('historico-limpar-confirmar').click();
    await expect(b.getByTestId('historico-apagar')).toHaveCount(0);
    await a.getByTestId('abrir-historico').click();
    await expect(a.getByTestId('historico-apagar')).toHaveCount(0);
    await ctx.close();
  });
});

test.describe('item 17: conteúdo das exportações', () => {
  test('Excel traz 12 linhas, Σ amortização = principal, saldo final 0 e total = tela; PDF é um PDF', async ({ page }) => {
    const fs = await import('node:fs');
    const XLSX = (await import('xlsx')).default ?? (await import('xlsx'));
    await abrirFluxo(page);
    await fluxoValido(page);
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    const [xls] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Excel' }).click()]);
    const wb = XLSX.read(fs.readFileSync((await xls.path())!));
    const linhas = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets['Cronograma']);
    expect(linhas).toHaveLength(12);
    const soma = (k: string) => Math.round(linhas.reduce((s, l) => s + Number(l[k]), 0) * 100) / 100;
    expect(soma('Amortização (R$)')).toBe(100000);
    expect(Number(linhas[11]['Saldo final (R$)'])).toBe(0);
    expect(linhas.every((l) => Number(l['Parcela (R$)']) >= 0 && Number(l['Saldo final (R$)']) >= 0)).toBe(true);
    const resumo = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['Resumo'], { header: 1 });
    const totalPago = Number(resumo.find((r) => r[0] === 'Total pago')![1]);
    expect(soma('Parcela (R$)')).toBe(totalPago);
    await expect(page.locator('[data-kpi]').filter({ hasText: 'Total Pago' }).first()).toContainText(
      totalPago.toLocaleString('pt-BR', { minimumFractionDigits: 2 }));
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar PDF' }).click()]);
    const bytes = fs.readFileSync((await pdf.path())!);
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(2000);
  });
});
