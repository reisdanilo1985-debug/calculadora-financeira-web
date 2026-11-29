import { test, expect } from '@playwright/test';

// A API não é necessária para carregar a tela: todas as chamadas /api/** são
// interceptadas com respostas vazias (nenhuma rede externa é usada).
test('calculadora carrega em 390x844 sem erros de console', async ({ page }) => {
  const erros: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(m.text());
  });
  page.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));

  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  );

  await page.goto('/#/app/calculadora');
  await expect(page.getByRole('button', { name: 'Calcular', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Fluxo Completo' }).first()).toBeVisible();

  // sem rolagem horizontal no mobile
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  expect(erros).toEqual([]);
});
