import { test, expect, type Page } from '@playwright/test';

/** Etapa 8 (390x844): erros de rede/HTTP traduzidos em PTAX e Câmbio (bug "Network Error" no preview). */
const ORIGEM = /Este endereço do app não está autorizado a usar o servidor de dados/;
const REDE = /Não consegui falar com o servidor de dados\. Verifique sua conexão e tente de novo\. Se estiver testando em um endereço de preview/;
const CRU = /Network Error|Request failed|status code/i;

const quote = { date: '2026-11-27T00:00:00', buyRate: 5.3, sellRate: 5.31, bulletinType: 'Fechamento', timestamp: '2026-11-27T13:00:00' };
const ptaxOk = {
  currency: 'USD', periodStart: '2026-10-30', periodEnd: '2026-11-29', bulletinType: 'Fechamento',
  averageBuyRate: 5.3, averageSellRate: 5.31, minSellRate: 5.2, minSellDate: '2026-11-02', maxSellRate: 5.4, maxSellDate: '2026-11-20',
  businessDays: 1, lastQuoteBuy: 5.3, lastQuoteSell: 5.31, lastQuoteDate: '2026-11-27', quotes: [quote],
};
const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

async function semRuido(page: Page) {
  await page.route('**/api/exchange/ptax/moedas', (r) => r.fulfill(json([{ simbolo: 'USD', nomeFormatado: 'Dólar', tipoMoeda: 'A' }])));
  await page.route('**/api/exchange/latest**', (r) => r.fulfill(json([])));
  await page.route('**/api/market/**', (r) => r.fulfill(json([])));
}

async function contrasteOk(alerta: ReturnType<Page['getByRole']>) {
  const razao = await alerta.evaluate((el) => {
    const lum = (c: string) => {
      const m = c.match(/[\d.]+/g)!.map(Number);
      const [r, g, b] = m.slice(0, 3).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const fg = getComputedStyle(el).color;
    const bg = getComputedStyle(el).backgroundColor;
    const [br, bgc, bb, ba = 1] = (bg.match(/[\d.]+/g) || []).map(Number);
    const bodyRgb = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || ['0', '0', '0']).map(Number);
    const mix = [br, bgc, bb].map((v, i) => v * ba + bodyRgb[i] * (1 - ba));
    const l1 = lum(fg), l2 = lum(`rgb(${mix.join(',')})`);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  });
  expect(razao).toBeGreaterThanOrEqual(4.5);
}

test.describe('Etapa 8: PTAX', () => {
  test('sem resposta (abort) → mensagem de rede + Tentar de novo (e depois 200 → resultado)', async ({ page }) => {
    await semRuido(page);
    let falhar = true;
    await page.route('**/api/exchange/ptax/cotacao**', (r) => (falhar ? r.abort('failed') : r.fulfill(json(ptaxOk))));
    await page.goto('/#/app/ptax');
    await page.getByRole('button', { name: 'Extrair PTAX' }).click();
    const alerta = page.getByRole('alert').filter({ hasText: REDE });
    await expect(alerta).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(CRU);
    await contrasteOk(alerta);
    falhar = false;
    await alerta.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.getByText(/Dossiê PTAX - USD/)).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: REDE })).toHaveCount(0);
  });

  test('403 JSON "Origem não permitida" → mensagem de origem', async ({ page }) => {
    await semRuido(page);
    await page.route('**/api/exchange/ptax/cotacao**', (r) => r.fulfill(json({ error: 'Origem não permitida' }, 403)));
    await page.goto('/#/app/ptax');
    await page.getByRole('button', { name: 'Extrair PTAX' }).click();
    const alerta = page.getByRole('alert').filter({ hasText: ORIGEM });
    await expect(alerta).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(CRU);
    await contrasteOk(alerta);
  });

  test('200 → resultado, sem alerta de erro', async ({ page }) => {
    await semRuido(page);
    await page.route('**/api/exchange/ptax/cotacao**', (r) => r.fulfill(json(ptaxOk)));
    await page.goto('/#/app/ptax');
    await page.getByRole('button', { name: 'Extrair PTAX' }).click();
    await expect(page.getByText(/Dossiê PTAX - USD/)).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: /servidor/ })).toHaveCount(0);
  });
});

test.describe('Etapa 8: Câmbio', () => {
  const resumo = [{ currency: 'USD', periodStart: '2026-10-30', periodEnd: '2026-11-29', averageRate: 5.3, minRate: 5.2, minRateDate: '2026-11-02', maxRate: 5.4, maxRateDate: '2026-11-20' }];
  const taxas = [{ currency: 'USD', count: 1, data: [{ date: '2026-11-27', sellValue: 5.31 }] }];

  test('sem resposta (abort) → mensagem de rede', async ({ page }) => {
    await semRuido(page);
    await page.route('**/api/exchange/summary**', (r) => r.abort('failed'));
    await page.route('**/api/exchange/rates**', (r) => r.abort('failed'));
    await page.goto('/#/app/cambio');
    await page.getByRole('button', { name: 'Gerar Relatório' }).click();
    const alerta = page.getByRole('alert').filter({ hasText: REDE });
    await expect(alerta).toBeVisible();
    await expect(alerta.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(CRU);
    await contrasteOk(alerta);
  });

  test('403 JSON "Origem não permitida" → mensagem de origem', async ({ page }) => {
    await semRuido(page);
    await page.route('**/api/exchange/summary**', (r) => r.fulfill(json({ error: 'Origem não permitida' }, 403)));
    await page.route('**/api/exchange/rates**', (r) => r.fulfill(json({ error: 'Origem não permitida' }, 403)));
    await page.goto('/#/app/cambio');
    await page.getByRole('button', { name: 'Gerar Relatório' }).click();
    await expect(page.getByRole('alert').filter({ hasText: ORIGEM })).toBeVisible();
    expect(await page.locator('body').innerText()).not.toMatch(CRU);
  });

  test('200 → resultado', async ({ page }) => {
    await semRuido(page);
    await page.route('**/api/exchange/summary**', (r) => r.fulfill(json(resumo)));
    await page.route('**/api/exchange/rates**', (r) => r.fulfill(json(taxas)));
    await page.goto('/#/app/cambio');
    await page.getByRole('button', { name: 'Gerar Relatório' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /servidor/ })).toHaveCount(0);
    await expect(page.getByText('5,3000').first()).toBeVisible();
  });
});
