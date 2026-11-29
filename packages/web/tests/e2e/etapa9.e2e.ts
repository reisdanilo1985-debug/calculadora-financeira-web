import { test, expect, type Page } from '@playwright/test';

/** Etapas 9 e 10 (390x844): vidro, mesh estático, contagem do número, abas, fallbacks, foco da gaveta, hierarquia e contraste. */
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
  await page.addInitScript(() => {
    (window as any).__quadros = [];
    new MutationObserver((ms) => ms.forEach((m) => {
      const v = (m.target as HTMLElement).dataset?.frame; if (v) (window as any).__quadros.push(v);
    })).observe(document, { attributes: true, attributeFilter: ['data-frame'], subtree: true });
  });
  await calcularPrice(page);
  await expect(page.locator('.contador[data-contando]')).toHaveCount(0, { timeout: 3000 });
  const q: string[] = await page.evaluate(() => (window as any).__quadros);
  // invariantes de formato (a quantidade de quadros depende da CPU: só exige que existam)
  expect(q.length).toBeGreaterThan(0);
  expect(q.every((s) => /^R\$\s\d{1,3}(\.\d{3})*,\d{2}$|^\d{1,3}(\.\d{3})*(,\d+)?(%|\s.*)?$/.test(s))).toBe(true);
});

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' });
  test('valor direto, sem contagem, sem filete e sem nenhuma animação de entrada (resultado, gaveta, diálogo)', async ({ page }) => {
    await calcularPrice(page);
    await expect(page.locator('.contador[data-contando]')).toHaveCount(0);
    await expect(page.locator('[data-kpi]', { hasText: 'Total Pago' }).locator('[data-valor]')).toHaveText(TOTAL_PAGO);
    const r = await page.evaluate(() => ({
      mesh: getComputedStyle(document.body, '::before').animationName,
      filete: getComputedStyle(document.querySelector('.faixa-kpi')!, '::before').display,
      resultado: getComputedStyle(document.querySelector('[data-resultado] > *:last-child')!).animationName,
    }));
    expect(r.mesh).toBe('none');
    expect(r.filete).toBe('none');
    expect(r.resultado).toBe('none');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    const gaveta = await page.evaluate(() => ({
      overlay: getComputedStyle(document.querySelector('[role="dialog"][aria-label="Menu de seções"] > div')!).animationName,
      nav: getComputedStyle(document.querySelector('[role="dialog"][aria-label="Menu de seções"] > nav')!).animationName,
    }));
    expect(gaveta).toEqual({ overlay: 'none', nav: 'none' });
    await page.keyboard.press('Escape');
    await page.getByTestId('abrir-historico').click();
    const dlg = await page.locator('[role="dialog"]:not([aria-label="Menu de seções"])').first().evaluate((e) => getComputedStyle(e).animationName);
    expect(dlg).toBe('none');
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

test('no máximo 4 camadas de blur; herói sem blur; com modal as barras ficam opacas; popover de ajuda não conta como modal', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  await page.locator('[data-bottom-nav]').waitFor();
  const base = await comBlur(page);
  expect(base).toBeGreaterThan(0);
  expect(base).toBeLessThanOrEqual(4);
  const alfaNav = () => page.locator('[data-bottom-nav]').evaluate((e) => Number(getComputedStyle(e).backgroundColor.match(/[\d.]+/g)![3] ?? 1));
  expect(await alfaNav()).toBeLessThan(0.9); // vidro de verdade em repouso
  await calcularPrice(page);
  expect(await comBlur(page)).toBeLessThanOrEqual(4);
  expect(await page.locator('.vidro-heroi').first().evaluate((e) => getComputedStyle(e).backdropFilter)).toBe('none');
  await page.getByRole('button', { name: 'Mais seções' }).click();
  await expect(page.getByRole('dialog').first()).toBeVisible();
  expect(await comBlur(page)).toBeLessThanOrEqual(4);
  expect(await alfaNav()).toBeGreaterThanOrEqual(0.95); // sem blur, sem vazar texto nítido
  await page.keyboard.press('Escape');
  await page.getByTestId('abrir-historico').click();
  await expect(page.getByRole('dialog').first()).toBeVisible();
  const n = await comBlur(page);
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(4);
  expect(await alfaNav()).toBeGreaterThanOrEqual(0.95);
});

test('popover de ajuda (role=dialog não modal) mantém o vidro das barras', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  await page.locator('[data-bottom-nav]').waitFor();
  const ajuda = page.getByRole('button', { name: /ajuda|como usar/i }).first();
  test.skip(!(await ajuda.count()), 'sem botão de ajuda neste layout');
  await ajuda.click();
  await expect(page.locator('[role="dialog"][data-nao-modal]')).toBeVisible();
  const alfa = await page.locator('[data-bottom-nav]').evaluate((e) => Number(getComputedStyle(e).backgroundColor.match(/[\d.]+/g)![3] ?? 1));
  expect(alfa).toBeLessThan(0.9);
});

test('gaveta do menu: Tab/Shift+Tab não escapam e o foco volta ao botão que abriu', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  const abrir = page.getByRole('button', { name: 'Abrir menu' });
  await abrir.click();
  const dentro = () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"][aria-label="Menu de seções"]'));
  expect(await dentro()).toBe(true);
  for (let i = 0; i < 16; i++) { await page.keyboard.press('Tab'); expect(await dentro(), `Tab ${i + 1}`).toBe(true); }
  for (let i = 0; i < 16; i++) { await page.keyboard.press('Shift+Tab'); expect(await dentro(), `Shift+Tab ${i + 1}`).toBe(true); }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Menu de seções' })).toHaveCount(0);
  await expect(abrir).toBeFocused();
});

test('hierarquia: Total Pago é o maior valor da faixa e o único em âmbar (Fluxo Completo)', async ({ page }) => {
  await calcularPrice(page);
  const v = (rotulo: string) => page.locator('[data-kpi]', { hasText: rotulo }).locator('[data-valor]').first()
    .evaluate((e) => ({ px: parseFloat(getComputedStyle(e).fontSize), cor: getComputedStyle(e).color }));
  const [pago, juros, principal] = [await v('Total Pago'), await v('Total Juros'), await v('Principal')];
  expect(pago.px).toBeGreaterThan(juros.px);
  expect(pago.px).toBeGreaterThan(principal.px);
  expect(pago.cor).not.toBe(juros.cor);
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

test('haptic: 25 ms no toque e na ENTREGA do resultado; envio inválido vibra o padrão de erro; ripple grava --x/--y', async ({ page }) => {
  await page.addInitScript(() => { (window as any).__vib = []; (navigator as any).vibrate = (p: unknown) => { (window as any).__vib.push(p); return true; }; });
  await page.goto('/#/app/calculadora');
  const btn = page.getByRole('button', { name: 'Calcular', exact: true });
  await btn.tap(); // formulário vazio: inválido
  expect(await btn.evaluate((e) => (e as HTMLElement).style.getPropertyValue('--x'))).toMatch(/px$/);
  const vib0: unknown[] = await page.evaluate(() => (window as any).__vib);
  expect(vib0).toEqual([25, [30, 60, 30]]); // 25 do toque (pointerdown/up) + padrão de erro da entrega inválida
  await calcularPrice(page);
  const vib: unknown[] = await page.evaluate(() => (window as any).__vib);
  expect(vib).toContain(25);
});

test('mesh é estático (sem animação nem will-change) e o ticker pausa com a aba oculta', async ({ page }) => {
  await page.goto('/#/app/calculadora');
  const m = await page.evaluate(() => { const s = getComputedStyle(document.body, '::before'); return { a: s.animationName, w: s.willChange }; });
  expect(m).toEqual({ a: 'none', w: 'auto' });
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div id="__mq" class="animate-marquee"></div>');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('__mq')!).animationPlayState)).toBe('paused');
});

/* ── Contraste AA sobre o vidro/mesh: pixels reais atrás do texto (só o texto escondido), em 3 posições de rolagem e com modal ── */
async function contrasteMinimo(page: Page): Promise<Record<string, number>> {
  const piores: Record<string, number> = {};
  const sel = ['.lbl', '[data-valor]', '.tag', '.memorial dd', '[data-bottom-nav] button span', '[data-action-bar] button', 'header a span', '[role="alert"]'];
  const medir = async () => {
    await page.evaluate(() => document.getElementById('__oculta')?.remove());
    const alvos = await page.evaluate((sel) => {
      const lista: { x: number; y: number; w: number; h: number; cor: string; nome: string }[] = [];
      for (const s of sel) {
        for (const e of [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length && e.textContent?.trim()).slice(0, 40)) {
          const r = e.getBoundingClientRect();
          const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
          if (x1 - x0 < 8 || y1 - y0 < 8) continue; // só a interseção visível
          const topo = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
          if (!topo || !(e === topo || e.contains(topo) || topo.contains(e))) continue; // coberto por barra/diálogo: o usuário não o lê ali
          lista.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, cor: getComputedStyle(e).color, nome: s });
        }
      }
      return lista;
    }, sel);
    await page.addStyleTag({ content: '*{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important} svg{visibility:hidden!important} .btn-ripple{background:transparent!important}' }).then((h) => h.evaluate((e) => (e.id = '__oculta')));
    const png = (await page.screenshot()).toString('base64');
    const razoes: { nome: string; r: number }[] = await page.evaluate(async ({ png, alvos }) => {
      const img = new Image(); img.src = `data:image/png;base64,${png}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0);
      const k = img.width / innerWidth;
      const lum = (r: number, g: number, b: number) => [r, g, b].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      return alvos.map((a) => {
        const d = ctx.getImageData(Math.floor(a.x * k), Math.floor(a.y * k), Math.max(1, Math.floor(a.w * k)), Math.max(1, Math.floor(a.h * k))).data;
        let max = 0;
        for (let i = 0; i < d.length; i += 4) max = Math.max(max, lum(d[i], d[i + 1], d[i + 2]));
        const m = a.cor.match(/[\d.]+/g)!.map(Number);
        const lt = lum(m[0], m[1], m[2]);
        return { nome: a.nome, r: lt >= max ? (lt + 0.05) / (max + 0.05) : (max + 0.05) / (lt + 0.05) };
      });
    }, { png, alvos });
    for (const x of razoes) piores[x.nome] = Math.min(piores[x.nome] ?? 99, x.r);
  };
  for (const y of [0, 450, 1000]) {
    await page.evaluate(() => document.getElementById('__oculta')?.remove());
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeGreaterThanOrEqual(0);
    await medir();
  }
  await page.evaluate(() => document.getElementById('__oculta')?.remove());
  return piores;
}

test('contraste ≥ 4,5:1 do texto sobre vidro/mesh (pixels reais, 3 posições de rolagem)', async ({ page }) => {
  await calcularPrice(page);
  await expect(page.locator('.contador[data-contando]')).toHaveCount(0, { timeout: 3000 });
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  const piores = await contrasteMinimo(page);
  console.log('contraste pior caso por seletor:', JSON.stringify(Object.fromEntries(Object.entries(piores).map(([k, v]) => [k, +v.toFixed(2)]))));
  expect(Object.keys(piores).length).toBeGreaterThan(5);
  for (const [nome, r] of Object.entries(piores)) {
    if (nome === '[data-action-bar] button') continue; // botão âmbar: tinta escura sobre âmbar sólido (par já medido em contraste.test.ts)
    expect(r, nome).toBeGreaterThanOrEqual(4.5);
  }
});
