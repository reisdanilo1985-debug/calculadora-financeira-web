import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

/**
 * P1-8: PWA com cálculo no aparelho. Roda o build de produção COM service worker (vite preview),
 * 390x844. Cold: 1º acesso instala o SW e enche os caches; warm: recarga com SW ativo; offline:
 * context.setOffline(true). Valores conferidos contra o core gravado na auditoria.
 */
test.use({ serviceWorkers: 'allow' });

// fixture versionada junto dos testes (saídas do core) — nada fora do Git
const REF = JSON.parse(fs.readFileSync(path.join(AQUI, '..', 'fixtures', 'core-obtido.json'), 'utf8'));
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');

async function prontoComSW(page: Page) {
  await page.goto('/#/app/calculadora');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // recarrega para a página passar a ser controlada pelo SW (clientsClaim cobre, mas garante o precache completo)
  await expect.poll(() => page.evaluate(async () => {
    const nomes = await caches.keys();
    const pre = nomes.find((n) => n.startsWith('workbox-precache'));
    return pre ? (await (await caches.open(pre)).keys()).length : 0;
  }), { timeout: 30_000 }).toBeGreaterThan(30);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
}

async function abrirFluxo(page: Page) {
  await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
}
async function preencherFluxo(page: Page, o: { principal: string; taxa: string; parcelas: string; sistema: string; porMes?: boolean }) {
  await page.getByLabel('Principal', { exact: true }).fill(o.principal);
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
  await page.getByLabel('Taxa de remuneração').fill(o.taxa);
  if (o.porMes) await page.getByRole('button', { name: 'a.m.', exact: true }).click();
  await page.getByLabel('Número de parcelas').fill(o.parcelas);
  await page.getByRole('button', { name: o.sistema }).last().click();
}
const calcular = (page: Page) => page.getByRole('button', { name: 'Calcular', exact: true }).click();
const kpi = (page: Page, nome: string) => page.locator('[data-kpi]').filter({ hasText: nome }).first();

/** Aba → título exato do <h1> + um controle funcional do painel (prova que o chunk e o painel montaram). */
const ABAS: { hash: string; titulo: string; controle: (p: Page) => ReturnType<Page['locator']> }[] = [
  { hash: 'calculadora', titulo: 'Calculadora de correção', controle: (p) => p.getByRole('button', { name: 'Calcular', exact: true }) },
  { hash: 'comparador', titulo: 'Comparador de cenários', controle: (p) => p.getByLabel('Montante inicial') },
  { hash: 'cambio', titulo: 'Câmbio e conversor', controle: (p) => p.getByLabel('Valor a converter') },
  { hash: 'ptax', titulo: 'PTAX oficial do BCB', controle: (p) => p.locator('main button').first() },
  { hash: 'tesouraria', titulo: 'Tesouraria', controle: (p) => p.locator('main [role="combobox"]').first() },
  { hash: 'contabil', titulo: 'Contábil e débitos', controle: (p) => p.locator('main [role="combobox"]').first() },
  { hash: 'opcoes', titulo: 'Opções e estratégias', controle: (p) => p.getByRole('button', { name: /Simular estratégia/ }) },
  { hash: 'wacc', titulo: 'WACC', controle: (p) => p.getByLabel('Taxa livre de risco') },
  { hash: 'aposentadoria', titulo: 'Aposentadoria', controle: (p) => p.getByLabel('Idade atual') },
  { hash: 'indices', titulo: 'Índices e administração', controle: (p) => p.getByRole('button', { name: /Atualizar Status/ }) },
];

async function abrirTodasAsAbas(page: Page) {
  for (const aba of ABAS) {
    await page.evaluate((h) => { window.location.hash = `#/app/${h}`; }, aba.hash);
    // título EXATO desta aba (não o da anterior) + controle funcional visível e sem tela de erro/skeleton
    await expect(page.locator('main h1'), aba.hash).toHaveText(aba.titulo);
    await expect(aba.controle(page).first(), `${aba.hash}: controle do painel`).toBeVisible();
    await expect(page.getByTestId('aba-indisponivel'), aba.hash).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Carregando…' }), aba.hash).toHaveCount(0);
  }
}

test.describe('offline no aparelho', () => {
  test('cold → warm → offline: abas lazy, Price, SAC e VP batem com o core', async ({ page, context }, testInfo) => {
    test.setTimeout(120_000);
    const SHOTS = testInfo.outputDir;
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));

    // ── cold: 1º acesso, só a calculadora aberta ──
    await prontoComSW(page);

    // chunks fora do precache (recharts) chegam ao cache de runtime em ociosidade
    await expect.poll(() => page.evaluate(async () => {
      const c = await caches.open('chunks-sob-demanda');
      return (await c.keys()).map((r) => r.url).filter((u) => /generateCategoricalChart|LineChart/.test(u)).length;
    }), { timeout: 40_000 }).toBeGreaterThanOrEqual(2);
    // xlsx / jspdf NÃO foram baixados nem precacheados
    const todas = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) urls.push(r.url);
      return urls;
    });
    expect(todas.filter((u) => /xlsx|jspdf|html2canvas/.test(u))).toEqual([]);

    // ── offline ──
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Fluxo Completo' }).first()).toBeVisible();

    // Price 100.000, 1% a.m., 360 → total do core (370.300,53) e 1ª parcela
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '1', porMes: true, parcelas: '360', sistema: 'Price' });
    await calcular(page);
    const res = page.locator('[data-resultado]');
    await expect(res).toBeVisible();
    await expect(res.getByText('Carregando…')).toHaveCount(0);
    await expect(kpi(page, 'Total Pago')).toContainText(brl(Math.round(REF.ff_PRICE_360.totalPayments * 100) / 100));
    await expect(res.locator('table').last().locator('tbody tr').first()).toContainText(
      (Math.round(REF.ff_PRICE_360.first.totalPayment * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
    );
    await expect(res.locator('table').last().locator('tbody tr')).toHaveCount(360);
    await expect(page.getByRole('status').filter({ hasText: 'continuam calculando no aparelho' })).toBeVisible();
    await page.waitForTimeout(900); // fim da rolagem suave até o resultado
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/depois-p4-offline-01-price.png` });

    // SAC 12 parcelas (recarrega offline: também prova o shell vindo do cache; form limpo)
    await page.reload();
    await abrirFluxo(page);
    await preencherFluxo(page, { principal: '100000', taxa: '1', porMes: true, parcelas: '12', sistema: 'SAC' });
    await calcular(page);
    await expect(kpi(page, 'Total Pago')).toContainText(brl(REF.ff_SAC_12.totalPayments));
    await expect(res.locator('table').last().locator('tbody tr').first()).toContainText(
      (Math.round(REF.ff_SAC_12.first.totalPayment * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
    );
    await page.waitForTimeout(900); // fim da rolagem suave até o resultado
    await page.screenshot({ path: `${SHOTS}/depois-p4-offline-02-sac.png` });

    // Valor Presente: 1 fluxo de R$ 1.000 em 01/01/2026, 12% a.a., ref. 01/01/2025 (base 365)
    await page.getByRole('button', { name: 'Valor Presente' }).first().click();
    await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
    await page.getByLabel('Taxa de desconto').fill('12');
    await page.getByPlaceholder('dd/mm/aaaa').nth(1).fill('01/01/2026');
    await page.getByPlaceholder('valor (± )').first().fill('1000');
    await calcular(page);
    await expect(page.locator('[data-resultado]')).toBeVisible();
    await expect(page.locator('[data-resultado]')).toContainText(brl(Math.round(REF.vp_1fluxo_365.totalPV * 100) / 100));
    await page.waitForTimeout(900); // fim da rolagem suave até o resultado
    await page.screenshot({ path: `${SHOTS}/depois-p4-offline-03-vp.png` });

    // todas as abas abrem offline, com título exato e um controle funcional de cada painel
    await abrirTodasAsAbas(page);
    await page.evaluate(() => { window.location.hash = '#/app/cambio'; });
    await expect(page.locator('main h1')).toHaveText('Câmbio e conversor');
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.waitForTimeout(900); // fim da rolagem suave até o resultado
    await page.screenshot({ path: `${SHOTS}/depois-p4-offline-04-cambio.png` });

    expect(erros).toEqual([]);
  });

  test('tese com índice offline: mensagem clara de que precisa de conexão', async ({ page, context }, testInfo) => {
    test.setTimeout(90_000);
    const SHOTS = testInfo.outputDir;
    await prontoComSW(page);
    await context.setOffline(true);
    await page.reload();
    // CDI (padrão) de um período fechado, sem rede
    await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
    await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
    await page.getByRole('button', { name: /Montante e Spread/ }).click();
    await page.getByLabel('Valor', { exact: true }).fill('10000');
    await calcular(page);
    await expect(page.getByText(/sem internet. Esta consulta precisa de conexão/i).first()).toBeVisible();
    await expect(page.locator('[data-resultado]')).toHaveCount(0);
    await page.waitForTimeout(900); // fim da rolagem suave até o resultado
    await page.screenshot({ path: `${SHOTS}/depois-p4-offline-05-indice-sem-rede.png` });
  });

  test('offline logo após a instalação e com economia de dados: abas pesadas não derrubam a tela', async ({ page, context }) => {
    test.setTimeout(120_000);
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    // economia de dados: o aquecimento do cache de runtime NÃO roda
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '4g' }, configurable: true });
    });
    await prontoComSW(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Calcular', exact: true })).toBeVisible();
    for (const aba of ABAS) {
      await page.evaluate((h) => { window.location.hash = `#/app/${h}`; }, aba.hash);
      // com ou sem o chunk em cache: a tela principal continua de pé (nav + título) e a aba monta OU avisa indisponibilidade
      await expect(page.getByRole('navigation').first(), aba.hash).toBeVisible();
      const montou = aba.controle(page).first();
      const aviso = page.getByTestId('aba-indisponivel');
      await expect(montou.or(aviso).first(), aba.hash).toBeVisible({ timeout: 15_000 });
    }
    // gráfico sem o chunk: aviso isolado no painel (Câmbio), nunca tela em branco
    await page.evaluate(() => { window.location.hash = '#/app/cambio'; });
    await expect(page.locator('main h1')).toHaveText('Câmbio e conversor');
    // reconectar: a aba indisponível (se houver) carrega sozinha
    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    for (const aba of ABAS) {
      await page.evaluate((h) => { window.location.hash = `#/app/${h}`; }, aba.hash);
      await expect(aba.controle(page).first(), `${aba.hash} após reconectar`).toBeVisible({ timeout: 20_000 });
    }
    expect(erros).toEqual([]);
  });
});

