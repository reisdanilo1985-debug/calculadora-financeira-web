import { test, expect } from '@playwright/test';
import { calculosTesouraria } from './layout/telas';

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

/** Com um resultado na tela, abrir outro cálculo lia o resultado antigo com os campos do novo e derrubava a aba. */
for (const [aba, titulo] of [['contabil', 'Arrendamento (CPC 06)'], ['tesouraria', 'Equivalência de taxas']] as const) {
  test(`${aba}: com um resultado aberto, dá para ir a qualquer outro cálculo`, async ({ page }) => {
    await page.goto(`/#/app/${aba}`);
    const escolher = async (nome: string) => {
      await page.locator('#tes-calculo').click();
      await page.getByRole('option', { name: nome, exact: true }).click();
    };
    const calcular = async () => {
      await escolher(titulo);
      await page.getByRole('button', { name: 'Calcular', exact: true }).click();
      await expect(page.getByText(/^(O que isso muda)$/i).first()).toBeVisible({ timeout: 15_000 });
    };
    for (const c of calculosTesouraria().filter((x) => x.aba === aba && x.titulo !== titulo)) {
      await calcular();
      await escolher(c.titulo);
      await expect(page.locator('main').getByRole('heading', { name: c.titulo, exact: true })).toBeVisible();
      await expect(page.getByTestId('aba-indisponivel')).toHaveCount(0);
      await expect(page.getByText(/^(O que isso muda)$/i)).toHaveCount(0);
    }
  });
}
