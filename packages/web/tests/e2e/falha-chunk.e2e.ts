import { test, expect } from '@playwright/test';

/** Falha de import de chunk (offline antes de a aba ser guardada): aviso isolado + retry ao reconectar. */
const sem = (page: import('@playwright/test').Page) =>
  page.route(/\/api\/.*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));

test('aba cujo chunk falha: aviso "indisponível offline", tela principal de pé, retry ao reconectar', async ({ page }) => {
  // usa a API local real dos E2E (o WACC lê parâmetros de mercado da API)
  const bloqueio = /\/assets\/WaccPanel-.*\.js/;
  await page.route(bloqueio, (r) => r.abort('internetdisconnected'));
  await page.goto('/#/app/calculadora');
  await expect(page.getByRole('button', { name: 'Calcular', exact: true })).toBeVisible();
  await page.evaluate(() => { window.location.hash = '#/app/wacc'; });
  await expect(page.getByTestId('aba-indisponivel')).toBeVisible();
  await expect(page.getByTestId('aba-indisponivel')).toContainText('indisponível offline');
  // a navegação continua funcionando
  await expect(page.getByRole('navigation').first()).toBeVisible();
  // volta a conexão: carrega sozinha
  await page.unroute(bloqueio);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByLabel('Taxa livre de risco')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('aba-indisponivel')).toHaveCount(0);
});

test('gráfico cujo chunk falha: só o gráfico some (Câmbio segue com os campos)', async ({ page }) => {
  await sem(page);
  await page.route(/\/api\/exchange\/rates.*/, (r) => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{ date: '2025-01-02', currency: 'USD', rate: 6.1, buy: 6.1, sell: 6.1 }, { date: '2025-01-03', currency: 'USD', rate: 6.2, buy: 6.2, sell: 6.2 }]),
  }));
  await page.route(/\/assets\/(CambioGrafico|generateCategoricalChart|LineChart)-.*\.js/, (r) => r.abort('internetdisconnected'));
  await page.goto('/#/app/cambio');
  await expect(page.getByLabel('Valor a converter')).toBeVisible();
  await expect(page.locator('main h1')).toHaveText('Câmbio e conversor');
});
