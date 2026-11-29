import { test, expect, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Calculadora12C } from '../../../core/src/hp12c/calculadora';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DIST = join(AQUI, '../../dist');

/** Mock de tela cheia + trava de orientação: registra as chamadas em window.__fs.calls. */
const MOCK_OK = () => {
  const w = window as unknown as { __fs: { calls: string[] } };
  w.__fs = { calls: [] };
  let el: Element | null = null;
  Object.defineProperty(document, 'fullscreenElement', { get: () => el, configurable: true });
  Element.prototype.requestFullscreen = function () { w.__fs.calls.push('fs'); el = document.documentElement; return Promise.resolve(); };
  document.exitFullscreen = () => { w.__fs.calls.push('exit'); el = null; return Promise.resolve(); };
  const o = screen.orientation as unknown as Record<string, unknown>;
  o.lock = async (t: string) => { w.__fs.calls.push('lock:' + t); };
  o.unlock = () => { w.__fs.calls.push('unlock'); };
};
/** iOS/Safari: nem tela cheia nem lock. */
const MOCK_SEM_API = () => {
  (window as unknown as { __fs: { calls: string[] } }).__fs = { calls: [] };
  delete (Element.prototype as unknown as Record<string, unknown>).requestFullscreen;
  delete (Element.prototype as unknown as Record<string, unknown>).webkitRequestFullscreen;
  delete (ScreenOrientation.prototype as unknown as Record<string, unknown>).lock;
};

const chamadas = (page: Page) => page.evaluate(() => (window as unknown as { __fs: { calls: string[] } }).__fs.calls);
const apiVazia = async (page: Page) => {
  await page.route(/\/api\/.*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
};
const tecla = (page: Page, id: string) => page.locator(`[data-tecla="${id}"]`);
const tocar = async (page: Page, ...ids: string[]) => { for (const id of ids) await tecla(page, id).tap(); };
const visor = (page: Page) => page.getByTestId('hp12c-visor');
const SAFE = { sai: { l: 47, r: 47, t: 0, b: 21 } };

test.describe('Etapa 12 · 12C em paisagem 844x390', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test.beforeEach(async ({ page }) => { await page.addInitScript(MOCK_OK); await apiVazia(page); });

  async function entrar(page: Page) {
    await page.goto('/#/app/hp12c');
    await page.getByRole('button', { name: /Entrar em modo 12C/ }).tap();
    await expect(page.locator('[data-hp12c]')).toBeVisible();
  }

  test('grade 10×4 visível, sem rolagem, alvos ≥ 44 px, faixa do visor ~33%, proporção das teclas, legendas sem corte', async ({ page }) => {
    await entrar(page);
    const teclas = page.locator('.hp-tecla');
    await expect(teclas).toHaveCount(39); // 10×4 = 40 células; ENTER ocupa duas
    const caixas = await teclas.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: r.width, h: r.height, id: (e as HTMLElement).dataset.tecla }; }));
    expect(new Set(caixas.map((c) => c.x)).size).toBe(10);
    expect(new Set(caixas.filter((c) => c.id !== 'ENTER').map((c) => c.y)).size).toBe(4);
    for (const c of caixas) {
      expect(c.w, `largura ${c.id}`).toBeGreaterThanOrEqual(44);
      expect(c.h, `altura ${c.id}`).toBeGreaterThanOrEqual(44);
    }
    const m = await page.evaluate(() => {
      const raiz = document.querySelector('.hp-raiz') as HTMLElement;
      const v = document.querySelector('.hp-visor')!.getBoundingClientRect();
      const cortes = [...document.querySelectorAll<HTMLElement>('.hp-tecla *')].filter((e) => e.textContent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
      const fonte = Math.min(...[...document.querySelectorAll<HTMLElement>('.hp-leg')].filter((e) => e.textContent).map((e) => parseFloat(getComputedStyle(e).fontSize)));
      return { sh: raiz.scrollHeight, ch: raiz.clientHeight, sw: raiz.scrollWidth, cw: raiz.clientWidth, visorH: v.height, cortes, fonte, docRola: document.documentElement.scrollHeight > innerHeight + 1 && getComputedStyle(raiz).position !== 'fixed' };
    });
    expect(m.sh).toBeLessThanOrEqual(m.ch);
    expect(m.sw).toBeLessThanOrEqual(m.cw);
    expect(m.cortes).toEqual([]);
    expect(m.fonte).toBeGreaterThanOrEqual(12);
    const prop = await page.evaluate(() => {
      const caixa = document.querySelector('.hp-caixa')!.getBoundingClientRect();
      const topo = document.querySelector('.hp-topo')!.getBoundingClientRect();
      const faixa = document.querySelector('.hp-faixa')!.getBoundingClientRect();
      const visor = document.querySelector('.hp-visor')!.getBoundingClientRect();
      const painel = document.querySelector('.hp-teclado-caixa')!;
      const c7 = document.querySelector('[data-tecla="7"]')!.getBoundingClientRect();
      const f7 = document.querySelector('[data-tecla="7"] .hp-tecla-face')!.getBoundingClientRect();
      const f8 = document.querySelector('[data-tecla="8"] .hp-tecla-face')!.getBoundingClientRect();
      const face = getComputedStyle(document.querySelector('[data-tecla="7"] .hp-tecla-face')!);
      const topoCs = getComputedStyle(document.querySelector('.hp-topo')!);
      const painelCs = getComputedStyle(painel);
      const bg = `${face.backgroundImage} ${face.backgroundColor}`;
      const canais = [...bg.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
      const visiveis = canais.filter(([r, g, b,]) => !(r === 0 && g === 0 && b === 0) && !bg.includes(`rgba(${r}, ${g}, ${b}, 0)`));
      const quasePreto = visiveis.length > 0 && visiveis.every(([r, g, b]) => r >= 20 && r <= 45 && g >= 20 && g <= 47 && b >= 20 && b <= 50 && Math.abs(r - g) <= 8);
      const prata = `${topoCs.backgroundImage} ${topoCs.backgroundColor}`;
      const prataCanais = [...prata.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
      const prataClara = prataCanais.some(([r, g, b]) => r >= 180 && g >= 175 && b >= 160);
      const friso = painelCs.borderTopColor;
      const frisoM = friso.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      const frisoDourado = !!frisoM && Number(frisoM[1]) > Number(frisoM[3]) + 20 && Number(frisoM[1]) >= 140;
      return {
        faixaPct: topo.height / caixa.height,
        visorFrac: visor.height / faixa.height,
        aspect: f7.width / f7.height,
        faceWFrac: f7.width / c7.width,
        gapFrac: (f8.left - f7.right) / c7.width,
        quasePreto,
        canais,
        prataClara,
        prataCanais,
        frisoDourado,
        friso,
        painelBg: painelCs.backgroundColor,
      };
    });
    // Faixa prata ~33%; o LCD preenche a maior parte da moldura dourada (não de toda a prata).
    expect(prop.faixaPct).toBeGreaterThanOrEqual(0.30);
    expect(prop.faixaPct).toBeLessThanOrEqual(0.36);
    expect(prop.visorFrac).toBeGreaterThanOrEqual(0.70);
    expect(prop.prataClara, `topo deveria ser prata, cores: ${JSON.stringify(prop.prataCanais)}`).toBe(true);
    expect(prop.frisoDourado, `friso do teclado: ${prop.friso}`).toBe(true);
    expect(prop.painelBg).toMatch(/rgb\(\s*21,\s*21,\s*21\s*\)/);
    // Tecla visível: ~72% da célula, ~1,15 de largura/altura, vão ~28% da célula (~26 px em 1024).
    expect(prop.aspect).toBeGreaterThanOrEqual(1.05);
    expect(prop.aspect).toBeLessThanOrEqual(1.25);
    expect(prop.faceWFrac).toBeGreaterThanOrEqual(0.66);
    expect(prop.faceWFrac).toBeLessThanOrEqual(0.80);
    expect(prop.gapFrac).toBeGreaterThanOrEqual(0.20);
    expect(prop.gapFrac).toBeLessThanOrEqual(0.34);
    // Face quase preta (canais ~20–45: não #000 absoluto, não cinza-chumbo #2e3033).
    expect(prop.quasePreto, `cores da face: ${JSON.stringify(prop.canais)}`).toBe(true);

    // legendas f (laranja) e g (azul-claro) com cores próprias
    const cores = await page.evaluate(() => [document.querySelector('.hp-leg-f')!, document.querySelector('.hp-leg-g')!].map((e) => getComputedStyle(e).color));
    expect(cores[0]).toBe('rgb(232, 120, 34)');
    expect(cores[1]).toBe('rgb(95, 184, 230)');
  });

  test('colchetes BOND/DEPRECIATION/CLEAR centrados sobre o grupo, sem sobrepor legendas', async ({ page }) => {
    await entrar(page);
    const r = await page.evaluate(() => {
      const box = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, cx: (r.left + r.right) / 2, w: r.width, h: r.height };
      };
      const overlap = (a: { l: number; r: number; t: number; b: number }, b: { l: number; r: number; t: number; b: number }) =>
        a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
      const nome = (id: string) => {
        const el = document.querySelector(`[data-colchete="${id}"] .hp-colchete-nome`);
        const linha = document.querySelector(`[data-colchete="${id}"]`);
        return { id, ...(el ? box(el) : { l: 0, r: 0, t: 0, b: 0, cx: 0, w: 0, h: 0 }), fs: el ? parseFloat(getComputedStyle(el).fontSize) : 0, grupo: linha ? box(linha) : null };
      };
      const cell = (id: string) => box(document.querySelector(`[data-tecla="${id}"]`)!);
      const nomes = ['BOND', 'DEPRECIATION', 'CLEAR'].map(nome);
      const legendas = [...document.querySelectorAll('.hp-leg-f, .hp-leg-g')].filter((e) => (e.textContent || '').trim()).map((e) => ({ t: (e.textContent || '').trim(), ...box(e), fs: parseFloat(getComputedStyle(e).fontSize) }));
      const faces = [...document.querySelectorAll('.hp-tecla-face')].map((e) => box(e));
      const choques: string[] = [];
      for (const n of nomes) {
        for (const L of legendas) {
          if (overlap(n, L)) choques.push(`${n.id} × ${L.t}`);
        }
        for (const [i, f] of faces.entries()) {
          if (overlap(n, f)) choques.push(`${n.id} × face#${i}`);
        }
      }
      const mid = (a: { l: number; r: number }, b: { l: number; r: number }) => (Math.min(a.l, b.l) + Math.max(a.r, b.r)) / 2;
      const ypx = cell('ypx'); const inv = cell('inv');
      const pt = cell('pt'); const pc = cell('pc');
      const sst = cell('SST'); const enter = cell('ENTER');
      const fEl = document.querySelector('.hp-legs .hp-leg-f');
      return {
        choques,
        nomes: nomes.map((n) => ({ id: n.id, cx: n.cx, w: n.w, h: n.h, fs: n.fs, gl: n.grupo?.l, gr: n.grupo?.r, gc: n.grupo ? (n.grupo.l + n.grupo.r) / 2 : 0 })),
        alvo: {
          BOND: mid(ypx, inv),
          DEPRECIATION: mid(pt, pc),
          CLEAR: mid(sst, enter),
        },
        fonteF: fEl ? parseFloat(getComputedStyle(fEl).fontSize) : 0,
      };
    });
    expect(r.choques, `sobreposição: ${r.choques.join(', ')}`).toEqual([]);
    for (const n of r.nomes) {
      expect(n.fs, `${n.id} deve ter o mesmo corpo das legendas f`).toBeGreaterThanOrEqual(12);
      expect(Math.abs(n.fs - r.fonteF), `${n.id} fonte ${n.fs} vs f ${r.fonteF}`).toBeLessThanOrEqual(0.5);
      // centrado no colchete (a linha do grupo) e no conjunto de colunas correspondente
      expect(Math.abs(n.cx - n.gc), `${n.id} não está no centro do colchete`).toBeLessThanOrEqual(3);
      const alvo = r.alvo[n.id as 'BOND' | 'DEPRECIATION' | 'CLEAR'];
      expect(Math.abs(n.cx - alvo), `${n.id} cx=${n.cx.toFixed(1)} alvo=${alvo.toFixed(1)}`).toBeLessThanOrEqual(8);
    }
  });

  test('toque de entrada dispara tela cheia e depois lock landscape; sair desfaz', async ({ page }) => {
    await entrar(page);
    expect(await chamadas(page)).toEqual(['fs', 'lock:landscape']);
    await page.getByRole('button', { name: 'Sair da 12C' }).tap();
    await expect.poll(() => chamadas(page)).toEqual(['fs', 'lock:landscape', 'unlock', 'exit']);
    await expect(page).toHaveURL(/#\/app\/calculadora/);
  });

  test('trocar de aba (hash) também faz unlock + exit', async ({ page }) => {
    await entrar(page);
    await page.evaluate(() => { location.hash = '#/app/cambio'; });
    await expect.poll(() => chamadas(page)).toEqual(['fs', 'lock:landscape', 'unlock', 'exit']);
    await expect(page.locator('[data-hp12c]')).toHaveCount(0);
  });

  test('sair da tela cheia por gesto do sistema mantém a aba funcional, sem reentrada', async ({ page }) => {
    await entrar(page);
    await page.evaluate(() => {
      // o navegador some com a tela cheia (Esc/voltar) e avisa por fullscreenchange
      (document as unknown as { exitFullscreen: () => Promise<void> }).exitFullscreen().then(() => document.dispatchEvent(new Event('fullscreenchange')));
    });
    await expect(page.getByRole('button', { name: 'Tela cheia e girar' })).toBeVisible();
    await tocar(page, '7');
    await expect(visor(page)).toHaveText('7');
    expect((await chamadas(page)).filter((c) => c === 'fs')).toHaveLength(1);
  });

  test('segurança de área: com entalhe/barra de gestos simulados as teclas ficam dentro da área útil', async ({ page }) => {
    await page.goto('/#/app/hp12c');
    await page.evaluate(({ sai }) => {
      const s = document.documentElement.style;
      s.setProperty('--hp-sai-l', `${sai.l}px`); s.setProperty('--hp-sai-r', `${sai.r}px`);
      s.setProperty('--hp-sai-t', `${sai.t}px`); s.setProperty('--hp-sai-b', `${sai.b}px`);
    }, SAFE);
    await page.getByRole('button', { name: /Entrar em modo 12C/ }).tap();
    const m = await page.evaluate(() => {
      const r = [...document.querySelectorAll('.hp-tecla, .hp-visor, .hp-ico')].map((e) => e.getBoundingClientRect());
      const raiz = document.querySelector('.hp-raiz') as HTMLElement;
      return { minX: Math.min(...r.map((b) => b.left)), maxX: Math.max(...r.map((b) => b.right)), maxY: Math.max(...r.map((b) => b.bottom)), minH: Math.min(...[...document.querySelectorAll('.hp-tecla')].map((e) => e.getBoundingClientRect().height)), sh: raiz.scrollHeight, ch: raiz.clientHeight };
    });
    expect(m.minX).toBeGreaterThanOrEqual(SAFE.sai.l);
    expect(m.maxX).toBeLessThanOrEqual(844 - SAFE.sai.r);
    expect(m.maxY).toBeLessThanOrEqual(390 - SAFE.sai.b);
    expect(m.minH).toBeGreaterThanOrEqual(44);
    expect(m.sh).toBeLessThanOrEqual(m.ch);
  });

  test('TVM por toque: 100000 PV, 1 i, 360 n, PMT = valor do core', async ({ page }) => {
    await entrar(page);
    await tocar(page, '1', '0', '0', '0', '0', '0', 'PV', '1', 'i', '3', '6', '0', 'n', 'PMT');
    const core = new Calculadora12C();
    ['1', '0', '0', '0', '0', '0', 'PV', '1', 'i', '3', '6', '0', 'n', 'PMT'].forEach((k) => core.tecla(k));
    expect(core.estado().display).toBe('-1,028.61');
    await expect(visor(page)).toHaveText(core.estado().display);
    await expect(page.locator('[data-ind="FIX"]')).toHaveText('FIX 2');
  });

  test('RPN: 2 ENTER 3 + = 5.00; f/g acendem indicadores; erro aparece', async ({ page }) => {
    await entrar(page);
    await tocar(page, '2', 'ENTER', '3', 'add');
    await expect(visor(page)).toHaveText('5.00');
    await tocar(page, 'f');
    await expect(page.locator('[data-ind="f"]')).toHaveAttribute('data-on', 'true');
    await tocar(page, 'g');
    await expect(page.locator('[data-ind="g"]')).toHaveAttribute('data-on', 'true');
    await expect(page.locator('[data-ind="f"]')).toHaveAttribute('data-on', 'false');
    await tocar(page, '8'); // g 8 = END; g 7 = BEG
    await tocar(page, 'g', '7');
    await expect(page.locator('[data-ind="BEGIN"]')).toHaveAttribute('data-on', 'true');
    await tocar(page, 'CLx', '0', 'div'); // x/0 → Error 0
    await tocar(page, 'ENTER', '0', 'div');
    await expect(visor(page)).toHaveText(/Error \d/);
  });

  test('teclado físico e leitor de tela (aria-live com debounce)', async ({ page }) => {
    await entrar(page);
    await page.keyboard.type('2');
    await page.keyboard.press('Enter');
    await page.keyboard.type('3');
    await page.keyboard.type('+');
    await expect(visor(page)).toHaveText('5.00');
    await expect(page.getByTestId('hp12c-anuncio')).toHaveText(/^Visor 5.00\. pagamentos no fim, END, FIX 2\./);
    expect(await page.getByTestId('hp12c-anuncio').getAttribute('aria-live')).toBe('polite');
    await page.keyboard.press('Backspace');
    await expect(visor(page)).toHaveText('0.00');
  });

  test('cada tecla tem aria-label; o estado persiste no aparelho (localStorage)', async ({ page }) => {
    await entrar(page);
    const sem = await page.locator('.hp-tecla').evaluateAll((els) => els.filter((e) => !e.getAttribute('aria-label')).length);
    expect(sem).toBe(0);
    await expect(page.getByRole('button', { name: 'PMT, pagamento' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'n, tempo (número de períodos)' })).toBeVisible();
    await tocar(page, '4', '2');
    await page.reload();
    await page.getByRole('button', { name: 'Continuar sem tela cheia' }).tap();
    await expect(visor(page)).toHaveText('42');
  });

  test('Etapa 13: Enter num botão focado (Ajuda) ativa o botão, não vira ENTER do motor; modos e f/g são anunciados', async ({ page }) => {
    await entrar(page);
    await tocar(page, '4', '2');
    await page.getByRole('button', { name: 'Ajuda da 12C' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Como usar a 12C' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fechar ajuda' })).toBeFocused(); // foco já dentro da ajuda
    // Radix só trata o Esc depois do 2º render da camada (isHighestLayer); nesse ponto o conteúdo ganha pointer-events:auto
    await expect(page.getByRole('dialog', { name: 'Como usar a 12C' })).toHaveCSS('pointer-events', 'auto');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Como usar a 12C' })).toHaveCount(0);
    await expect(visor(page)).toHaveText('42'); // o Esc que fechou a ajuda não vira CLx
    const an = page.getByTestId('hp12c-anuncio');
    await tocar(page, 'g');
    await expect(an).toContainText('tecla g ativa');
    await expect(page.getByRole('button', { name: /^CF0, função g de PV/ })).toBeVisible();
    await tocar(page, '7'); // g 7 = BEG, mesmo valor no visor
    await expect(an).toContainText('BEG');
    await expect(an).not.toContainText('tecla g');
  });

  test('Etapa 13: fundo do app inerte enquanto a 12C está à vista; foco dentro da calculadora', async ({ page }) => {
    await entrar(page);
    expect(await page.evaluate(() => document.getElementById('root')!.hasAttribute('inert'))).toBe(true);
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-hp12c]'))).toBe(true);
    await page.getByRole('button', { name: 'Sair da 12C' }).tap();
    expect(await page.evaluate(() => document.getElementById('root')!.hasAttribute('inert'))).toBe(false);
  });

  test('ajuda em bottom sheet traz o fluxo básico e a nota de não afiliação', async ({ page }) => {
    await entrar(page);
    await page.getByRole('button', { name: 'Ajuda da 12C' }).tap();
    const d = page.getByRole('dialog', { name: 'Como usar a 12C' });
    await expect(d).toBeVisible();
    await expect(d).toContainText('ENTER');
    await expect(d).toContainText('não afiliado à Hewlett-Packard');
    const caixa = (await d.boundingBox())!;
    expect(caixa.y + caixa.height).toBeLessThanOrEqual(390 + 1);
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
  });
});

test.describe('Etapa 12 · retrato 390x844', () => {
  test('sem lock/fullscreen: overlay "Gire o celular" em retrato e a paisagem aparece ao girar', async ({ page }) => {
    await page.addInitScript(MOCK_SEM_API); await apiVazia(page);
    await page.goto('/#/app/calculadora');
    await page.locator('[data-bottom-nav]').getByRole('button', { name: 'Calculadora 12C' }).tap();
    const gire = page.getByRole('dialog', { name: 'Gire o celular' });
    await expect(gire).toBeVisible();
    await expect(gire).toContainText('Gire o celular');
    expect(await chamadas(page)).toEqual([]);
    // Etapa 13: teclas encobertas fora da ordem de Tab/foco; foco no aviso
    expect(await page.evaluate(() => document.querySelector('.hp-caixa')!.hasAttribute('inert'))).toBe(true);
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-hp12c-gire]'))).toBe(true);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(gire).toHaveCount(0);
    await expect(page.locator('.hp-tecla')).toHaveCount(39);
    expect(await page.evaluate(() => document.querySelector('.hp-caixa')!.hasAttribute('inert'))).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(gire).toBeVisible();
    // escape: usar em pé, com rolagem
    await gire.getByRole('button', { name: /Usar em pé/ }).tap();
    await expect(gire).toHaveCount(0);
    await expect(page.locator('.hp-tecla').first()).toBeVisible();
  });

  test('animação do "gire" respeita prefers-reduced-motion', async ({ page }) => {
    await page.addInitScript(MOCK_SEM_API); await apiVazia(page);
    await page.goto('/#/app/calculadora');
    const anim = () => page.locator('.hp-gire-icone').evaluate((e) => getComputedStyle(e).animationName);
    await page.locator('[data-bottom-nav]').getByRole('button', { name: 'Calculadora 12C' }).tap();
    await expect(page.locator('.hp-gire-icone')).toBeVisible();
    expect(await anim()).toBe('hp-gira');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await anim()).toBe('none');
  });

  for (const w of [390, 320]) {
    test(`botão 12C visível e inteiro na barra inferior (${w}px)`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 });
      await apiVazia(page);
      await page.goto('/#/app/calculadora');
      const nav = page.locator('[data-bottom-nav]');
      const b = nav.getByRole('button', { name: 'Calculadora 12C' });
      await expect(b).toBeVisible();
      const r = (await b.boundingBox())!;
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.width).toBeLessThanOrEqual(w);
      const rot = await nav.locator('button span[aria-hidden]').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 0.5).map((e) => e.textContent));
      expect(rot, 'rótulos da barra cortados').toEqual([]);
      await expect(b.locator('svg')).toBeVisible();
    });
  }

  test('menu "Mais" (gaveta) também lista a Calculadora 12C e entra pelo toque', async ({ page }) => {
    await page.addInitScript(MOCK_OK); await apiVazia(page);
    await page.goto('/#/app/cambio');
    await page.getByRole('button', { name: 'Mais seções' }).tap();
    await page.getByRole('dialog', { name: 'Menu de seções' }).getByRole('button', { name: 'Calculadora 12C' }).tap();
    await expect.poll(() => chamadas(page)).toEqual(['fs', 'lock:landscape']);
    await expect(page).toHaveURL(/#\/app\/hp12c/);
  });

  test('deep link / atalho: tela de entrada com botão grande; sem gesto não chama fullscreen', async ({ page }) => {
    await page.addInitScript(MOCK_OK); await apiVazia(page);
    await page.goto('/#/app/hp12c');
    const botao = page.getByRole('button', { name: 'Entrar em modo 12C (tela cheia)' });
    await expect(botao).toBeVisible();
    expect((await botao.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    expect(await chamadas(page)).toEqual([]);
    await expect(page.locator('[data-hp12c]')).toHaveCount(0);
    await botao.tap();
    await expect.poll(() => chamadas(page)).toEqual(['fs', 'lock:landscape']);
  });

  test('o caminho /hp12c abre a aba (redireciona para o hash)', async ({ page }) => {
    await apiVazia(page);
    await page.goto('/hp12c');
    await expect(page).toHaveURL(/\/#\/app\/hp12c$/);
    await expect(page.getByRole('button', { name: /Entrar em modo 12C/ })).toBeVisible();
    await expect(page).toHaveTitle(/Calculadora 12C/);
  });

  test('desktop em retrato largo (≥700 px): sem overlay, mesmo layout', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 1000 });
    await page.addInitScript(MOCK_SEM_API); await apiVazia(page);
    await page.goto('/#/app/hp12c');
    await page.getByRole('button', { name: 'Continuar sem tela cheia' }).click();
    await expect(page.locator('.hp-tecla')).toHaveCount(39);
    await expect(page.getByRole('dialog', { name: 'Gire o celular' })).toHaveCount(0);
  });
});

test.describe('Etapa 12 · build / manifest', () => {
  test('manifest gerado: orientation any, atalho Calculadora 12C com ícone existente', () => {
    const m = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'));
    expect(m.orientation).toBe('any');
    const s = m.shortcuts.find((x: { name: string }) => x.name === 'Calculadora 12C');
    expect(s).toBeTruthy();
    expect(s.url).toBe('/#/app/hp12c');
    expect(s.icons?.length).toBeGreaterThan(0);
    for (const i of s.icons) expect(existsSync(join(DIST, i.src.replace(/^\//, ''))), i.src).toBe(true);
    expect(m.shortcuts.length).toBe(5);
  });
});
