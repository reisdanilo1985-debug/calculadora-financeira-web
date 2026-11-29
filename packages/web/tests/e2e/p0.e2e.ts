import { test, expect, type Page } from '@playwright/test';

/** E2E dos critérios P0 (390x844): usa a API real local (core), sem rede externa. */
const sem = async (page: Page) => {
  // chamadas que não são cálculo (ticker, índices…) respondem vazio
  await page.route(/\/api\/(?!calcular).*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
};

async function abrirFluxo(page: Page) {
  await sem(page);
  await page.goto('/#/app/calculadora');
  await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
}

async function preencherFluxo(page: Page, o: { principal: string; taxa: string; parcelas: string; sistema?: string; unidade?: 'a.a.' | 'a.m.' }) {
  await page.getByLabel('Principal', { exact: true }).fill(o.principal);
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
  await page.getByLabel('Taxa de remuneração').fill(o.taxa);
  if (o.unidade === 'a.m.') await page.getByRole('button', { name: 'a.m.', exact: true }).click();
  await page.getByLabel('Número de parcelas').fill(o.parcelas);
  await page.getByRole('button', { name: o.sistema ?? 'Price' }).last().click();
}


/** Payload do cálculo: teses sem índice calculam no aparelho (evento `calculo:local`); as demais vão à API. */
function esperarPayload(page: Page): Promise<any> {
  return page.evaluate(() => new Promise((ok) => window.addEventListener('calculo:local', (e) => ok((e as CustomEvent).detail), { once: true })));
}

/** Tese que depende de índice (CDI): é a que ainda passa pela API; Fluxo Completo/VP calculam no aparelho. */
async function abrirCorrecaoCdi(page: Page) {
  await sem(page);
  await page.goto('/#/app/calculadora');
  await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
  await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
  await page.getByRole('button', { name: /Montante e Spread/ }).click();
  await page.getByLabel('Valor', { exact: true }).fill('10000');
}

const calcular = (page: Page) => page.getByRole('button', { name: 'Calcular', exact: true }).click();

test.describe('P0-2 KPIs sem truncamento', () => {
  test('principal 1.234.567,89: nenhum elemento do resultado corta ou usa reticências', async ({ page }) => {
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '1.234.567,89', taxa: '12,5', parcelas: '360', sistema: 'SAC' });
    await calcular(page);
    const res = page.locator('[data-resultado]');
    await expect(res).toBeVisible();
    await expect(res.locator('[data-kpi]').first()).toBeVisible();
    const ruins = await res.evaluate((raiz) => {
      const out: string[] = [];
      const dentroDeScroll = (el: Element) => !!el.closest('[data-scroll-x]');
      for (const el of Array.from(raiz.querySelectorAll('*'))) {
        const cs = getComputedStyle(el);
        const he = el as HTMLElement;
        if (cs.textOverflow === 'ellipsis') out.push(`ellipsis: ${he.className}`);
        // contêiner de rolagem horizontal é intencional; só os elementos fora dele são conferidos
        if (!dentroDeScroll(el) && !el.hasAttribute('data-scroll-x') && he.scrollWidth > he.clientWidth + 1 && cs.display !== 'inline') {
          if (el.closest('svg') || el instanceof SVGElement) continue;
          out.push(`overflow ${he.scrollWidth}>${he.clientWidth}: ${he.tagName}.${he.className}`.slice(0, 160));
        }
        // células das tabelas rolantes também não podem cortar o texto
        if (dentroDeScroll(el) && (el.tagName === 'TD' || el.tagName === 'TH') && he.scrollWidth > he.clientWidth + 1) out.push(`célula cortada: ${he.textContent}`);
      }
      return out;
    });
    expect(ruins).toEqual([]);
    // valor do principal completo e visível
    await expect(res.getByText(/R\$\s*1\.234\.567,89/).first()).toBeVisible();
    const hOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(hOverflow).toBeLessThanOrEqual(0);
  });
});

test.describe('P0-3 formatação pt-BR', () => {
  test('nenhum número com "." decimal no resultado; unidades corretas', async ({ page }) => {
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '12,682503013196978', parcelas: '12' });
    await calcular(page);
    const txt = await page.locator('[data-resultado]').innerText();
    // "." só como milhar (seguido de exatamente 3 dígitos); nunca "12.6825" / "0.892857"
    expect(txt).not.toMatch(/\d\.(?!\d{3}(?!\d))\d/);
    expect(txt).not.toMatch(/\bNaN\b|undefined/);
    expect(txt).toMatch(/12,6825%/);
    expect(txt).toMatch(/12 parcelas/);
  });
});

test.describe('P0-4/P0-5 campos numéricos pt-BR e payload', () => {
  test('atributos do campo: texto, teclado decimal, fonte ≥ 16px', async ({ page }) => {
    await abrirFluxo(page);
    const taxa = page.getByLabel('Taxa de remuneração');
    await expect(taxa).toHaveAttribute('type', 'text');
    await expect(taxa).toHaveAttribute('inputmode', 'decimal');
    await expect(page.getByLabel('Número de parcelas')).toHaveAttribute('inputmode', 'numeric');
    for (const l of ['Taxa de remuneração', 'Número de parcelas', 'Principal']) {
      const fs = await page.getByLabel(l, { exact: true }).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      expect(fs).toBeGreaterThanOrEqual(16);
    }
    // nenhum <input type=number> restante na tela
    expect(await page.locator('input[type=number]').count()).toBe(0);
  });

  for (const [digitado, esperado] of [['1,5', 1.5], ['1.5', 1.5], ['12,682503', 12.682503], ['1.234', 1.234], ['0', 0]] as const) {
    test(`taxa "${digitado}" chega à API como ${esperado}`, async ({ page }) => {
      await abrirFluxo(page);
      await preencherFluxo(page, { principal: '100000', taxa: digitado, parcelas: '12' });
      const req = esperarPayload(page);
      await calcular(page);
      const body = await req;
      expect(body.remunerationRate).toBe(esperado);
      expect(body.numberOfPeriods).toBe(12);
      expect(body.initialAmount).toBe(100000);
    });
  }

  for (const digitado of ['1.234,56', '1234,56', '1234.56']) {
    test(`campo R$ "${digitado}" → R$ 1.234,56 (campo e payload)`, async ({ page }) => {
      await abrirFluxo(page);
      await preencherFluxo(page, { principal: digitado, taxa: '10', parcelas: '12' });
      await page.getByLabel('Número de parcelas').focus();
      await page.getByLabel('Principal', { exact: true }).blur();
      await expect(page.getByLabel('Principal', { exact: true })).toHaveValue(/^R\$\s1\.234,56$/);
      const req = esperarPayload(page);
      await calcular(page);
      expect((await req).initialAmount).toBe(1234.56);
    });
  }

  test('entrada inválida mostra erro legível e não envia lixo', async ({ page }) => {
    await abrirFluxo(page);
    const campo = page.getByLabel('Número de parcelas');
    await campo.fill('1,5');
    await campo.blur();
    await expect(page.getByText('Informe um número inteiro.')).toBeVisible();
    await campo.fill('601');
    await campo.blur();
    await expect(page.getByText('O máximo é 600.')).toBeVisible();
  });
});

test.describe('P0-6 nome do arquivo exportado', () => {
  test('Price → fluxo-price_AAAA-MM-DD.xlsx / .pdf', async ({ page }) => {
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '1', unidade: 'a.m.', parcelas: '12', sistema: 'Price' });
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    const [xls] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Excel' }).click()]);
    expect(xls.suggestedFilename()).toMatch(/^fluxo-price_\d{4}-\d{2}-\d{2}\.xlsx$/);
    const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar PDF' }).click()]);
    expect(pdf.suggestedFilename()).toMatch(/^fluxo-price_\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});

test.describe('P0-7 erros, resultado obsoleto e rolagem', () => {
  test('sem conexão: mensagem em pt-BR, role=alert, contraste ≥ 4,5:1', async ({ page, context }) => {
    await abrirCorrecaoCdi(page);
    await page.route('**/api/calcular', (r) => r.abort('internetdisconnected'));
    await calcular(page);
    const alerta = page.getByRole('alert').filter({ hasText: /está sem internet|Não consegui falar/ });
    await expect(alerta).toBeVisible();
    await expect(alerta).toHaveText(/Não consegui falar com o servidor de dados/);
    expect(await page.locator('body').innerText()).not.toMatch(/Network Error|ao lado/);
    const razao = await alerta.evaluate((el) => {
      const lum = (c: string) => {
        const m = c.match(/[\d.]+/g)!.map(Number);
        const [r, g, b] = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      // fundo efetivo: primeiro ancestral opaco; a caixa tem tinta translúcida sobre o fundo escuro do app
      const fg = lum(getComputedStyle(el).color);
      const bg = lum(getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)' ? 'rgb(11,19,38)' : getComputedStyle(document.body).backgroundColor);
      const [a, b] = [fg, bg].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });
    expect(razao).toBeGreaterThanOrEqual(4.5);
    void context;
  });

  test('erro 500 do servidor: mensagem própria', async ({ page }) => {
    await abrirCorrecaoCdi(page);
    await page.route('**/api/calcular', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' }));
    await calcular(page);
    await expect(page.getByRole('alert').filter({ hasText: 'O servidor de dados teve um problema' })).toBeVisible();
  });

  test('trocar de tese limpa o resultado e ignora a resposta atrasada', async ({ page }) => {
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '10', parcelas: '12' });
    // 1) resultado existe
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    // 2) trocar de tese limpa
    await page.getByRole('button', { name: 'Valor Presente' }).first().click();
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
    // 3) resposta atrasada (tese com índice, que ainda passa pela API): dispara o cálculo lento e troca de tese antes de chegar
    await page.getByRole('button', { name: 'Simples' }).first().click();
    await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
    await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
    await page.getByRole('button', { name: /Montante e Spread/ }).click();
    await page.getByLabel('Valor', { exact: true }).fill('10000');
    await page.route('**/api/calcular', async (r) => {
      await new Promise((ok) => setTimeout(ok, 1500));
      await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ initialAmount: 10000, finalAmount: 10100, accumulatedFactor: 1.01, variationPercent: 1, startDate: '2025-01-02T03:00:00.000Z', endDate: '2025-02-03T03:00:00.000Z', indexType: 'CDI', dayCountBasis: 252, totalAmortized: 0, memoryRows: [], signChanges: 0 }) });
    });
    await calcular(page);
    await page.getByRole('button', { name: 'Valor Presente' }).first().click();
    await page.waitForTimeout(2500);
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
  });

  for (const altura of [844, 508]) {
    test(`rola até o resultado após calcular (390x${altura})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: altura });
      await abrirFluxo(page);
      await preencherFluxo(page, { principal: '100000', taxa: '10', parcelas: '12' });
      await calcular(page);
      const res = page.locator('[data-resultado]');
      await expect(res).toBeVisible();
      await expect.poll(async () => (await res.boundingBox())!.y, { timeout: 5000 }).toBeLessThan(altura * 0.5);
      const top = (await res.boundingBox())!.y;
      expect(top).toBeGreaterThanOrEqual(0);
      await expect(res).toBeFocused();
    });
  }

  test('prefers-reduced-motion: rola sem animação', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '10', parcelas: '12' });
    await page.evaluate(() => {
      (window as any).__behaviors = [];
      const orig = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (arg?: any) { (window as any).__behaviors.push(arg?.behavior); return orig.call(this, arg); };
    });
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as any).__behaviors)).toContain('auto');
  });
});

test.describe('i) arredondamento de parcelas, ponta a ponta', () => {
  test('Price 100.000, 1% a.m., 360: soma das parcelas exibidas = total exibido; saldo final 0,00', async ({ page }) => {
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '1', unidade: 'a.m.', parcelas: '360', sistema: 'Price' });
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    const brl = (t: string) => Math.round(parseFloat(t.replace(/[^\d,-]/g, '').replace(',', '.')) * 100);
    const linhas = await page.locator('[data-resultado] table').last().locator('tbody tr').allInnerTexts();
    expect(linhas.length).toBe(360);
    let soma = 0;
    let ultimoSaldo = -1;
    for (const l of linhas) {
      const cel = l.split('\t');
      soma += brl(cel[cel.length - 2]); // Parcela
      ultimoSaldo = brl(cel[cel.length - 1]);
    }
    expect(ultimoSaldo).toBe(0);
    const totalTxt = await page.locator('[data-kpi]').filter({ hasText: 'Total Pago' }).first().innerText();
    const total = brl(totalTxt.split('\n').find((x) => /R\$/.test(x))!);
    expect(soma).toBe(total);
    expect(total).toBe(37030053);
  });

  test('taxa zero ponta a ponta (Price, 12 parcelas de R$ 1.000,00)', async ({ page }) => {
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '12000', taxa: '0', parcelas: '12', sistema: 'Price' });
    await calcular(page);
    const res = page.locator('[data-resultado]');
    await expect(res).toBeVisible();
    await expect(res.locator('[data-kpi]').filter({ hasText: 'Total Juros' }).first()).toContainText(/R\$\s*0,00/);
    await expect(res.locator('table').last().locator('tbody tr').first()).toContainText('1.000,00');
  });
});
