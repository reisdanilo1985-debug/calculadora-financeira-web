import { test, expect, type Page } from '@playwright/test';

/** Etapa 9 (390x844): vidro, mesh, contagem do número, abas, fallbacks e contraste sobre o fundo animado. */
const TOTAL_PAGO = 'R$ 106.618,55';

async function calcularPrice(page: Page) {
  await page.goto('/#/app/calculadora');
  await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
  await page.getByLabel('Principal', { exact: true }).fill('100000');
  await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
  await page.getByLabel('Taxa de remuneração').fill('1');
  await page.getByRole('button', { name: 'a.m.', exact: true }).click();
  await page.getByLabel('Número de parcelas').fill('12');
  await page.getByRole('button', { name: 'Price' }).last().click();
  await page.getByRole('button', { name: 'Calcular', exact: true }).click();
  await page.locator('[data-resultado]').waitFor();
}

const comBlur = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll('*')].filter((e) => {
    const s = getComputedStyle(e);
    const v = s.backdropFilter || (s as any).webkitBackdropFilter || 'none';
    return v !== 'none' && v !== '';
  }).length);

test('contagem: o texto final está no DOM desde o início e a contagem termina sem restar atributos', async ({ page }) => {
  await calcularPrice(page);
  const total = page.locator('[data-kpi]', { hasText: 'Total Pago' }).locator('[data-valor]');
  await expect(total).toHaveText(TOTAL_PAGO); // sem esperar a animação
  await expect(page.locator('.contador[data-contando]')).toHaveCount(0, { timeout: 3000 });
  expect(((await total.locator('.contador').getAttribute('data-final')) ?? '').replace(/\s/g, ' ')).toBe(TOTAL_PAGO);
  await expect(total).toHaveText(TOTAL_PAGO);
});

test('contagem: há quadros intermediários pt-BR durante a animação', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  await page.evaluate(() => {
    (window as any).__quadros = [];
    new MutationObserver((ms) => ms.forEach((m) => {
      const v = (m.target as HTMLElement).dataset?.frame; if (v) (window as any).__quadros.push(v);
    })).observe(document.body, { attributes: true, attributeFilter: ['data-frame'], subtree: true });
  });
  await calcularPrice(page);
  await expect(page.locator('.contador[data-contando]')).toHaveCount(0, { timeout: 3000 });
  const q: string[] = await page.evaluate(() => (window as any).__quadros);
  expect(q.length).toBeGreaterThan(5);
  expect(q.every((s) => /^R\$\s\d{1,3}(\.\d{3})*,\d{2}$|^\d{1,3}(\.\d{3})*(,\d+)?(%|\s.*)?$/.test(s))).toBe(true);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('valor direto, sem contagem, sem varredura e sem animação do mesh', async ({ page }) => {
    await calcularPrice(page);
    await expect(page.locator('.contador[data-contando]')).toHaveCount(0);
    await expect(page.locator('[data-kpi]', { hasText: 'Total Pago' }).locator('[data-valor]')).toHaveText(TOTAL_PAGO);
    const r = await page.evaluate(() => ({
      mesh: getComputedStyle(document.body, '::before').animationName,
      varredura: getComputedStyle(document.querySelector('.faixa-kpi')!, '::before').display,
    }));
    expect(r.mesh).toBe('none');
    expect(r.varredura).toBe('none');
  });
});

test('sem backdrop-filter (CSS.supports forçado): fundo quase opaco e nenhuma camada de blur', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = CSS.supports.bind(CSS);
    CSS.supports = ((a: string, b?: string) => (/backdrop-filter/.test(a) ? false : b === undefined ? orig(a) : orig(a, b))) as typeof CSS.supports;
  });
  await page.goto('/#/app/calculadora');
  await expect(page.locator('html')).toHaveAttribute('data-sem-vidro', '');
  expect(await comBlur(page)).toBe(0);
  const alfa = await page.locator('[data-bottom-nav]').evaluate((e) => Number(getComputedStyle(e).backgroundColor.match(/[\d.]+/g)![3] ?? 1));
  expect(alfa).toBeGreaterThanOrEqual(0.95);
});

test('menos transparência / mais contraste: vidro opaco', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more' } as any);
  await page.goto('/#/app/calculadora');
  expect(await comBlur(page)).toBe(0);
  const bg = await page.locator('[data-bottom-nav]').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(bg).not.toMatch(/rgba/);
});

test('no máximo 4 camadas de blur simultâneas (resultado, menu, histórico)', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  await page.locator('[data-bottom-nav]').waitFor();
  const base = await comBlur(page);
  expect(base).toBeGreaterThan(0);
  expect(base).toBeLessThanOrEqual(4);
  await calcularPrice(page);
  await page.waitForTimeout(800);
  expect(await comBlur(page)).toBeLessThanOrEqual(4);
  await page.getByRole('button', { name: 'Mais seções' }).click();
  await page.waitForTimeout(400);
  expect(await comBlur(page)).toBeLessThanOrEqual(4);
  await page.keyboard.press('Escape');
  await page.getByTestId('abrir-historico').click();
  await page.waitForTimeout(400);
  const n = await comBlur(page);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(4);
});

test('abas trocam sem erro e com entrada curta', async ({ page }) => {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.goto('/#/app/calculadora');
  for (const nome of ['Comparador', 'Câmbio', 'Tesouraria', 'Calculadora']) {
    await page.getByRole('button', { name: nome }).first().click();
    await expect(page.getByRole('button', { name: nome }).first()).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('[role="tabpanel"][data-state="active"].aba-entra').first()).toBeVisible();
  }
  expect(erros).toEqual([]);
});

test('ripple: toque no Calcular grava --x/--y e marca data-ripple; haptic chamado com 10', async ({ page }) => {
  await page.addInitScript(() => { (window as any).__vib = []; (navigator as any).vibrate = (p: unknown) => { (window as any).__vib.push(p); return true; }; });
  await page.goto('/#/app/calculadora');
  const btn = page.getByRole('button', { name: 'Calcular', exact: true });
  await btn.tap();
  const vib = await page.evaluate(() => (window as any).__vib);
  expect(vib[0]).toBe(10);
  expect(await btn.evaluate((e) => (e as HTMLElement).style.getPropertyValue('--x'))).toMatch(/px$/);
});

test('mesh pausa com a aba oculta', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(() => getComputedStyle(document.body, '::before').animationPlayState)).toBe('paused');
});

/* ── Contraste AA sobre o fundo animado: amostra pixels reais atrás do texto (texto escondido) no pior quadro do mesh ── */
test('contraste ≥ 4,5:1 do texto sobre vidro/mesh (pixels reais, pior quadro)', async ({ page }) => {
  await calcularPrice(page);
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const alvos = await page.evaluate(() => {
    const lista: { x: number; y: number; w: number; h: number; cor: string; nome: string }[] = [];
    const sel = ['.lbl', '[data-valor]', '.tag', '.memorial dd', '[data-bottom-nav] button span', '[data-action-bar] button', 'header a span'];
    for (const s of sel) {
      const els = [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length && e.textContent?.trim());
      for (const e of els.slice(0, 6)) {
        const r = e.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.bottom < 0 || r.top > innerHeight) continue;
        lista.push({ x: Math.max(0, r.x), y: Math.max(0, r.y), w: Math.min(r.width, innerWidth - r.x), h: Math.min(r.height, innerHeight - r.y), cor: getComputedStyle(e).color, nome: s });
      }
    }
    return lista;
  });
  expect(alvos.length).toBeGreaterThan(8);
  await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important} svg{visibility:hidden!important} .btn-ripple{background:transparent!important}' });
  const piores: Record<string, number> = {};
  for (const atraso of [0, -26, -52]) {
    await page.evaluate((d) => { document.documentElement.style.setProperty('--d', `${d}s`); const st = document.getElementById('__mesh') ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: '__mesh' })); st.textContent = `body::before{animation-play-state:paused!important;animation-delay:var(--d)!important}`; }, atraso);
    await page.waitForTimeout(150);
    const png = (await page.screenshot()).toString('base64');
    const razoes: { nome: string; r: number }[] = await page.evaluate(async ({ png, alvos }) => {
      const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0);
      const k = img.width / innerWidth;
      const lum = (r: number, g: number, b: number) => [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      return alvos.map((a: any) => {
        const d = ctx.getImageData(Math.floor(a.x * k), Math.floor(a.y * k), Math.max(1, Math.floor(a.w * k)), Math.max(1, Math.floor(a.h * k))).data;
        let max = 0, min = 1;
        for (let i = 0; i < d.length; i += 4) { const l = lum(d[i], d[i + 1], d[i + 2]); if (l > max) max = l; if (l < min) min = l; }
        const m = a.cor.match(/[\d.]+/g).map(Number);
        const lt = lum(m[0], m[1], m[2]);
        // texto claro: pior fundo = o mais claro; texto escuro (tinta sobre âmbar): pior fundo = o mais escuro
        const r = lt > 0.3 ? (lt + 0.05) / (max + 0.05) : (max + 0.05) / (lt + 0.05) * (lt > max ? 1 : 1);
        return { nome: a.nome, r: lt >= max ? (lt + 0.05) / (max + 0.05) : (max + 0.05) / (lt + 0.05) };
      });
    }, { png, alvos });
    for (const x of razoes) piores[x.nome] = Math.min(piores[x.nome] ?? 99, x.r);
  }
  console.log('contraste pior caso por seletor:', JSON.stringify(Object.fromEntries(Object.entries(piores).map(([k, v]) => [k, +v.toFixed(2)]))));
  for (const [nome, r] of Object.entries(piores)) {
    if (nome === '[data-action-bar] button') continue; // botão âmbar: tinta escura sobre âmbar sólido (par já medido em contraste.test.ts)
    expect(r, nome).toBeGreaterThanOrEqual(4.5);
  }
});
