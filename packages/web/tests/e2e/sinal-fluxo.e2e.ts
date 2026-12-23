import { test, expect, type Page } from '@playwright/test';

/**
 * Sinal de cada fluxo por botão: o teclado numérico do Android não tem "−".
 * O resultado precisa ser igual ao do valor digitado com menos, e a data precisa caber inteira.
 */
async function valorPresente(page: Page) {
  await page.goto('/#/app/calculadora');
  await page.getByRole('button', { name: 'Valor Presente' }).first().click();
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
  await page.getByLabel('Taxa de desconto').fill('12');
  await page.getByLabel('Data do fluxo 1').fill('01/01/2026');
  await page.getByLabel('Data do fluxo 2').fill('01/01/2027');
}
const sinal = (page: Page, i: number, qual: 'Entrada' | 'Saída') =>
  page.getByRole('group', { name: `Sinal do fluxo ${i}` }).getByRole('button', { name: new RegExp(`^${qual}`) });
async function calcular(page: Page) {
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  await expect(page.locator('[data-resultado]')).toBeVisible();
  const kpi = page.locator('[data-resultado] [data-valor]').first();
  await expect(page.locator('.contador[data-contando]')).toHaveCount(0, { timeout: 5000 });
  return (await kpi.textContent())!.replace(/\s/g, ' ');
}

test('saída pelo botão dá o mesmo resultado que o menos digitado', async ({ page }) => {
  await valorPresente(page);
  await page.getByLabel('Valor do fluxo 1').fill('1000');
  await sinal(page, 1, 'Saída').click();
  await page.getByLabel('Valor do fluxo 2').fill('5000');
  const peloBotao = await calcular(page);
  await page.goto('about:blank');

  await valorPresente(page);
  await page.getByLabel('Valor do fluxo 1').fill('-1000');
  await page.getByLabel('Valor do fluxo 2').fill('5000');
  expect(await calcular(page)).toBe(peloBotao);
  expect(peloBotao).toMatch(/\d/);
});

test('colar negativo marca a saída, tira o menos do campo e não inverte duas vezes', async ({ page }) => {
  await valorPresente(page);
  const valor = page.getByLabel('Valor do fluxo 1');
  await expect(valor).toHaveAttribute('inputmode', 'decimal');
  await sinal(page, 1, 'Saída').click();
  await valor.fill('-1.000,50');
  await expect(valor).toHaveValue('1.000,50');
  await expect(sinal(page, 1, 'Saída')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Total nominal: -R$ 1.000,50')).toBeVisible();
  await sinal(page, 1, 'Entrada').click();
  await expect(valor).toHaveValue('1.000,50');
  await expect(sinal(page, 1, 'Saída')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('Total nominal: R$ 1.000,50')).toBeVisible();
});

test('sinal funciona pelo teclado e não depende só de cor', async ({ page }) => {
  await valorPresente(page);
  const saida = sinal(page, 1, 'Saída');
  await saida.focus();
  await page.keyboard.press('Space');
  await expect(saida).toHaveAttribute('aria-pressed', 'true');
  await expect(saida).toContainText('−');
  await expect(saida).toContainText('Saída');
});

for (const largura of [320, 360, 390]) {
  test(`data do fluxo aparece inteira em ${largura} px`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await valorPresente(page);
    for (const campo of await page.getByPlaceholder('dd/mm/aaaa').all()) {
      const m = await campo.evaluate((el: HTMLInputElement) => {
        const s = getComputedStyle(el);
        const c = document.createElement('canvas').getContext('2d')!;
        c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const texto = c.measureText('00/00/0000').width;
        const linha = [...(el.closest('.flex-wrap')?.children ?? [])].map(e => Math.round(e.getBoundingClientRect().width));
        // clientWidth de <input> no Chrome já vem sem o padding; a caixa medida não tem essa ambiguidade.
        const livre = el.getBoundingClientRect().width - ['borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight']
          .reduce((t, k) => t + parseFloat(s[k as 'paddingLeft']), 0);
        return { campo: el.getAttribute('aria-label') ?? el.id, livre, texto, fonte: c.font, padding: s.padding, linha };
      });
      expect(m.livre, JSON.stringify(m)).toBeGreaterThanOrEqual(m.texto);
    }
    // a partir de 360 px, data e sinal ficam na mesma linha: dois andares por fluxo, não três
    if (largura >= 360) {
      const y = (l: ReturnType<Page['locator']>) => l.evaluate((e) => Math.round(e.getBoundingClientRect().top));
      const [data, botoes] = [await y(page.getByLabel('Data do fluxo 1')), await y(page.getByRole('group', { name: 'Sinal do fluxo 1' }))];
      expect(Math.abs(data - botoes)).toBeLessThanOrEqual(2);
    }
  });
}
