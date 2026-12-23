import { test, expect } from '@playwright/test';

/**
 * Trocar de cálculo com o anterior ainda em andamento: a resposta atrasada é do outro cálculo e não
 * pode aparecer sob o título novo (visto no site: o saldo da Poupança em "Depósitos mensais").
 */
test('resposta atrasada não aparece no cálculo escolhido depois', async ({ page }) => {
  let soltar = () => {};
  const espera = new Promise<void>((r) => { soltar = r; });
  let respondida = false;
  await page.route('**/tesouraria/calc/poupanca', async (route) => {
    await espera;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ valorFinal: 10703.21, rendimento: 703.21 }) });
    respondida = true;
  });
  await page.goto('/#/app/tesouraria');
  const escolher = async (nome: string) => {
    await page.locator('#tes-calculo').click();
    await page.getByRole('option', { name: nome, exact: true }).click();
  };
  await escolher('Poupança');
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Calculando…' })).toBeVisible();
  await escolher('Depósitos mensais');
  await expect(page.getByRole('button', { name: 'Calcular', exact: true })).toBeEnabled();
  soltar();
  await expect.poll(() => respondida).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.getByText('10.703,21')).toHaveCount(0);
});
