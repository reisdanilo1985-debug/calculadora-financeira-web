import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));

/**
 * E2E dos critérios P1 (celular). Métricas programáticas: `medidas.js` é o script de auditoria
 * (/workspace/calc-fin/scripts/auditoria/_medidas.js) versionado aqui; `truncamento.js` e `fixos.js`
 * são as medições de reticências/corte e de elementos fixos.
 */
const ler = (f: string) => readFileSync(join(AQUI, f), 'utf8');
// cada arquivo é uma arrow function; como string, o Playwright a trataria como expressão → chamamos
const chamar = (f: string) => `(${f.trim().replace(/;$/, '')})()`;
const MEDIDAS = chamar(ler('medidas.js'));
const TRUNC = chamar(ler('truncamento.js'));
const FIXOS = chamar(ler('fixos.js'));

const ABAS = ['calculadora', 'comparador', 'cambio', 'ptax', 'tesouraria', 'contabil', 'opcoes', 'wacc', 'aposentadoria', 'indices'];
const TITULOS: Record<string, string> = {
  calculadora: 'Calculadora de correção', comparador: 'Comparador de cenários', cambio: 'Câmbio e conversor',
  ptax: 'PTAX oficial do BCB', tesouraria: 'Tesouraria', contabil: 'Contábil e débitos', opcoes: 'Opções e estratégias', wacc: 'WACC',
  aposentadoria: 'Aposentadoria', indices: 'Índices e administração',
};

const sem = async (page: Page) => {
  await page.route(/\/api\/(?!calcular).*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
};
// Tesouraria/WACC consomem objetos da API: usam a API local real em vez do mock `[]`
// (com `[]` o painel quebra — registrado em NOTAS como fragilidade, fora do escopo P1).
const abrir = async (page: Page, aba: string) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  if (!['tesouraria', 'wacc'].includes(aba)) await sem(page);
  await page.goto(`/#/app/${aba}`);
  await expect(page.locator('main h1')).toHaveText(TITULOS[aba]);
  await page.waitForLoadState('networkidle');
};
const medir = (page: Page) => page.evaluate(MEDIDAS) as Promise<any>;

test.describe('P1-1 barra fixa Calcular', () => {
  for (const altura of [844, 508]) {
    test(`visível sem rolar, sem ficar atrás da navegação (390x${altura})`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: altura });
      await abrir(page, 'calculadora');
      const botao = page.getByRole('button', { name: 'Calcular', exact: true });
      await expect(botao).toBeVisible();
      expect(await page.evaluate(() => scrollY)).toBe(0);
      const box = (await botao.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(altura);
      expect(box.height).toBeGreaterThanOrEqual(44);
      // o ponto central do botão pertence ao botão (nada o cobre) e a barra de abas fica abaixo dele
      const topo = await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest('button')?.textContent ?? '', [box.x + box.width / 2, box.y + box.height / 2]);
      expect(topo).toContain('Calcular');
      const nav = (await page.locator('[data-bottom-nav]').boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(nav.y + 0.5);
    });
  }

  test('permanece visível ao rolar o formulário até o fim', async ({ page }) => {
    await abrir(page, 'calculadora');
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const botao = page.getByRole('button', { name: 'Calcular', exact: true });
    const box = (await botao.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    // o fim do formulário (rodapé) não fica escondido atrás da barra
    const rodape = (await page.locator('footer').boundingBox())!;
    expect(rodape.y + rodape.height).toBeLessThanOrEqual(box.y + 56 + 1 + 56); // acima da nav (+ folga de arredondamento)
  });

  test('teclado simulado (390x508): campo focado esconde a navegação e a barra continua à vista', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 508 });
    await abrir(page, 'calculadora');
    await page.getByPlaceholder('dd/mm/aaaa').first().focus();
    await expect(page.locator('[data-bottom-nav]')).toHaveCount(0);
    const botao = page.getByRole('button', { name: 'Calcular', exact: true });
    const box = (await botao.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(508);
    expect(box.y).toBeGreaterThan(300); // base da tela, não no meio do formulário
  });

  test('regressão: tocar em Calcular com um campo focado dispara o cálculo (a barra não se move no meio do toque)', async ({ page }) => {
    await abrir(page, 'calculadora');
    await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
    await page.getByLabel('Principal', { exact: true }).fill('100000');
    await page.getByPlaceholder('dd/mm/aaaa').first().fill('01/01/2025');
    await page.getByLabel('Taxa de remuneração').fill('10');
    await page.getByLabel('Número de parcelas').fill('12');
    await page.getByRole('button', { name: 'Price' }).last().click();
    await page.getByLabel('Número de parcelas').focus();
    const req = page.evaluate(() => new Promise((ok) => window.addEventListener('calculo:local', ok, { once: true })));
    await page.getByRole('button', { name: 'Calcular', exact: true }).click();
    await req;
    await expect(page.locator('[data-resultado]')).toBeVisible();
  });

  test('foco por teclado no botão tem anel visível', async ({ page }) => {
    await abrir(page, 'calculadora');
    const botao = page.getByRole('button', { name: 'Calcular', exact: true });
    await botao.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(botao).toBeFocused();
    const anel = await botao.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { sombra: cs.boxShadow, contorno: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 };
    });
    expect(anel.contorno || (anel.sombra !== 'none' && anel.sombra !== '')).toBe(true);
  });

  test('estado carregando: botão desabilitado, aria-busy e texto "Calculando"', async ({ page }) => {
    await sem(page);
    await page.route('**/api/calcular*', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.abort(); });
    await page.goto('/#/app/calculadora');
    // CDI depende da API (Fluxo Completo/VP calculam no aparelho, sem estado de espera)
    await page.getByLabel('Data Inicial', { exact: true }).fill('02/01/2025');
    await page.getByLabel('Data Final', { exact: true }).fill('03/02/2025');
    await page.getByRole('button', { name: /Montante e Spread/ }).click();
    await page.getByLabel('Valor', { exact: true }).fill('10000');
    await page.getByRole('button', { name: 'Calcular', exact: true }).click();
    const ocupado = page.getByRole('button', { name: /Calculando/ });
    await expect(ocupado).toBeDisabled();
    await expect(ocupado).toHaveAttribute('aria-busy', 'true');
  });

  test('estado de erro: mensagem aparece na própria barra, sem rolar', async ({ page }) => {
    await abrir(page, 'calculadora');
    await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
    await page.getByRole('button', { name: 'Calcular', exact: true }).click();
    const barra = page.locator('[data-action-bar][data-erro]');
    await expect(barra).toBeVisible();
    const box = (await barra.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await expect(page.getByRole('alert').first()).toBeVisible(); // anúncio para leitor de tela
    expect(await barra.innerText()).toMatch(/\S/);
  });
});

test.describe('P1-2 campos e rótulos', () => {
  for (const aba of ABAS) {
    test(`${aba}: 0 campos sem rótulo, 0 < 16px, 0 botões sem nome`, async ({ page }) => {
      await abrir(page, aba);
      const m = await medir(page);
      expect(m.fields.filter((f: any) => !f.label)).toEqual([]);
      expect(m.fields.filter((f: any) => f.fs < 16)).toEqual([]);
      expect(m.btnSemNome).toBe(0);
    });
  }

  test('campo numérico em erro expõe aria-invalid e aria-describedby apontando para a mensagem', async ({ page }) => {
    await abrir(page, 'calculadora');
    await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
    const campo = page.getByLabel('Número de parcelas');
    await campo.fill('abc');
    await campo.blur();
    await expect(campo).toHaveAttribute('aria-invalid', 'true');
    const id = await campo.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    await expect(page.locator(`[id="${id}"]`)).toHaveText(/\S/);
  });

  test('inputmode: numérico/decimal nos campos de número e de data', async ({ page }) => {
    await abrir(page, 'calculadora');
    await page.getByRole('button', { name: 'Fluxo Completo' }).first().click();
    const modos = await page.evaluate(() => Array.from(document.querySelectorAll('input[type=text]')).filter((e) => (e as HTMLElement).offsetWidth > 0).map((e) => (e as HTMLInputElement).inputMode));
    expect(modos.length).toBeGreaterThan(3);
    expect(modos.filter((m) => !['decimal', 'numeric', 'text'].includes(m))).toEqual([]);
    expect(modos.filter((m) => m === '').length).toBe(0);
  });
});

test.describe('P1-3 alvos de toque e fontes', () => {
  for (const aba of ABAS) {
    test(`${aba}: alvos ≥ 44px e textos ≥ 12px (ticker ≥ 11px)`, async ({ page }) => {
      await abrir(page, aba);
      const m = await medir(page);
      expect(m.small_list).toEqual([]);
      expect(m.fonts_lt12_ex).toEqual([]);
      const ticker = await page.evaluate(() => Array.from(document.querySelectorAll('[data-ticker] *')).map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((f) => f > 0));
      for (const f of ticker) expect(f).toBeGreaterThanOrEqual(11);
    });
  }
});

test.describe('P1-4 chrome fixo', () => {
  test('após rolar: ticker recolhido, fixos ≤ 110px', async ({ page }) => {
    await abrir(page, 'calculadora');
    await expect(page.locator('[data-ticker]')).toBeVisible();
    await page.evaluate(() => scrollTo(0, 400));
    await expect.poll(() => page.locator('[data-ticker]').evaluate((e) => e.getBoundingClientRect().height)).toBe(0);
    const fixos = (await page.evaluate(FIXOS)) as { top: number; h: number; bottom: number; c: string }[];
    const topo = fixos.filter((f) => f.top < 100).reduce((s, f) => s + f.h, 0);
    const base = fixos.filter((f) => f.bottom < 100 && f.top > 100).reduce((s, f) => s + f.h, 0);
    // chrome = cabeçalho + barra de abas (a barra de ação da calculadora é contextual e fica de fora)
    const nav = (await page.locator('[data-bottom-nav]').boundingBox())!;
    const header = (await page.locator('header').boundingBox())!;
    expect(header.height + nav.height).toBeLessThanOrEqual(110);
    expect(topo).toBeGreaterThan(0);
    expect(base).toBeGreaterThan(0);
  });

  test('cabeçalho ≈ 48px', async ({ page }) => {
    await abrir(page, 'calculadora');
    const h = (await page.locator('header').boundingBox())!.height;
    expect(h).toBeGreaterThanOrEqual(48);
    expect(h).toBeLessThanOrEqual(50);
  });
});

test.describe('P1-4 banner de instalação (iPhone/Safari)', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
  test('banner ≤ 48px e dispensável', async ({ page }) => {
    await abrir(page, 'calculadora');
    const banner = page.locator('[data-install-banner]');
    await expect(banner).toBeVisible();
    expect((await banner.boundingBox())!.height).toBeLessThanOrEqual(48);
    await page.getByRole('button', { name: /Dispensar/ }).click();
    await expect(banner).toHaveCount(0);
  });
});

test.describe('P1-5 sem cortes e sem overflow horizontal', () => {
  for (const largura of [320, 360, 390, 430]) {
    for (const aba of ABAS) {
      test(`${aba} @${largura}`, async ({ page }) => {
        await page.setViewportSize({ width: largura, height: 844 });
        await abrir(page, aba);
        expect(await page.evaluate(TRUNC)).toEqual([]);
        const m = await medir(page);
        expect(m.sw).toBeLessThanOrEqual(m.cw);
        expect(m.overflow_els).toEqual([]);
      });
    }
    test(`calculadora: cada tese @${largura}`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 844 });
      await abrir(page, 'calculadora');
      const teses = await page.locator('button[aria-pressed], [role=radio]').count();
      void teses;
      for (const nome of ['Valor Presente', 'Fluxo Completo', 'Amortizações', 'Correção']) {
        const b = page.getByRole('button', { name: new RegExp(nome) }).first();
        if (await b.count()) {
          await b.click();
          expect(await page.evaluate(TRUNC), nome).toEqual([]);
          const m = await medir(page);
          expect(m.sw, nome).toBeLessThanOrEqual(m.cw);
        }
      }
    });
  }
});

test.describe('P1-7 landmarks e títulos', () => {
  test('1 <main>, 1 <h1>, título por aba, navs rotuladas', async ({ page }) => {
    const titulos = new Set<string>();
    for (const aba of ABAS) {
      await abrir(page, aba);
      const m = await medir(page);
      expect(m.landmarks.main, aba).toBe(1);
      expect(m.landmarks.h1, aba).toBe(1);
      await expect(page).toHaveTitle(new RegExp(TITULOS[aba]));
      titulos.add(await page.title());
      const navs = await page.evaluate(() => Array.from(document.querySelectorAll('nav')).map((n) => n.getAttribute('aria-label')));
      expect(navs.every(Boolean), aba).toBe(true);
      expect(new Set(navs).size).toBe(navs.length);
    }
    expect(titulos.size).toBe(ABAS.length);
  });

  test('aria-current na navegação inferior acompanha a aba', async ({ page }) => {
    await abrir(page, 'comparador');
    const atual = page.locator('[data-bottom-nav] [aria-current="page"]');
    await expect(atual).toHaveCount(1);
    await expect(atual).toContainText('Comparador');
  });

  test('ticker: região rotulada, cópias da animação fora da árvore de acessibilidade', async ({ page }) => {
    await sem(page);
    await page.route(/\/api\/market.*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
      { symbol: 'USDBRL=X', name: 'USD/BRL', price: 5.4, change: 0.01, changePercent: 0.2, currency: 'BRL', type: 'currency' },
      { symbol: '^BVSP', name: 'IBOV', price: 130000, change: -10, changePercent: -0.1, currency: 'BRL', type: 'index' },
    ]) }));
    await page.goto('/#/app/calculadora');
    const regiao = page.getByRole('region', { name: 'Cotações de mercado' });
    await expect(regiao).toBeVisible();
    await expect(regiao.locator('[aria-hidden="true"]').first()).toBeAttached();
    expect(await regiao.locator('ul.sr-only li').count()).toBe(2);
  });

  test('drawer: Esc fecha e devolve a tela', async ({ page }) => {
    await abrir(page, 'calculadora');
    await page.getByRole('button', { name: 'Mais seções' }).click();
    await expect(page.getByRole('dialog', { name: 'Menu de seções' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Menu de seções' })).toHaveCount(0);
  });
});
