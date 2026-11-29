/**
 * Auditoria 12C · Estágio 2 — E2E pela UI: clica nos botões REAIS do painel (inclusive f/g) e confere o texto
 * do visor (`data-testid="hp12c-visor"`, o mesmo que os E2E das etapas 12/14 leem).
 * Os casos vêm de casos-manual.json (filtrado, 1+ por família); o gabarito é o manual, nunca o motor.
 *  - falha que continua aberta → test.fail (Estágio 3: só S6-p85-01 e APC-p188-02, com justificativa em triagem.md)
 *  - função pendente → test.skip com motivo.
 */
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { aplicarErrata, motivoPendente, type Caso } from '../../../core/tests/hp12c/__auditoria__/casos-util';
import { FALHAS_CONHECIDAS } from '../../../core/tests/hp12c/__auditoria__/falhas-conhecidas';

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

/** token do JSON → tecla física do painel (atributo data-tecla). */
const PRIM: Record<string, string> = {
  '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', 'x<>y': 'xy', RDOWN: 'rdn', yx: 'ypx', '1/x': 'inv', 'DELTA%': 'dp', '%T': 'pt', '%': 'pc',
  SIGMA: 'sigma', 'SIGMA+': 'sigma', '.': 'dot',
};
const F: Record<string, string> = { AMORT: 'n', NPV: 'PV', RND: 'PMT', IRR: 'FV', SL: 'pt', SOYD: 'dp', DB: 'pc', CLEAR_SIGMA: 'SST', CLEAR_FIN: 'xy', CLEAR_REG: 'CLx' };
const G: Record<string, string> = {
  '12x': 'n', '12div': 'i', CF0: 'PV', CFj: 'PMT', Nj: 'FV', DATE: 'CHS', BEG: '7', END: '8', DDYS: 'EEX', 'D.MY': '4', 'M.DY': '5',
  SQRT: 'ypx', EXP: 'inv', LN: 'pt', FRAC: 'dp', INTG: 'pc', MEAN: '0', STDEV: 'dot', XHAT_R: '1', YHAT_R: '2', XW: '6', FACT: '3', LSTx: 'ENTER', 'SIGMA-': 'sigma',
};
function idsDoToken(tok: string, prefixo: 'f' | 'g' | null): string[] {
  if (/^-?\d*\.?\d+$/.test(tok)) {
    const neg = tok.startsWith('-');
    return [...(neg ? tok.slice(1) : tok)].map((c) => (c === '.' ? 'dot' : c)).concat(neg ? ['CHS'] : []);
  }
  if (prefixo === 'f') { const m = /^FIX(\d)$/.exec(tok); return [m ? m[1] : F[tok] ?? tok]; }
  if (prefixo === 'g') return [G[tok] ?? tok];
  return [PRIM[tok] ?? tok];
}

/** aceita o visor do manual e, só para as duas classes de formato já catalogadas, a forma do motor. */
function aceitos(esp: string): string | RegExp {
  const alt = [esp];
  if (/^-?[\d.]+,$/.test(esp)) alt.push(esp.slice(0, -1));
  if (/^\d\d,\d\d,\d{4} \d$/.test(esp)) alt.push(esp.replace(/,/g, '-'));
  const rx = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return alt.length === 1 ? esp : new RegExp(`^(${alt.map(rx).join('|')})$`);
}

const visor = (page: Page) => page.getByTestId('hp12c-visor');
const tecla = (page: Page, id: string) => page.locator(`[data-tecla="${id}"]`);
async function tocar(page: Page, ...ids: string[]) { for (const id of ids) await tecla(page, id).tap(); }

async function entrar(page: Page) {
  await page.goto('/#/app/hp12c');
  await page.getByRole('button', { name: /Entrar em modo 12C/ }).tap();
  await expect(page.locator('[data-hp12c]')).toBeVisible();
  // Gabarito do manual é typography BR (1.028,61). Default do produto é HP (1,028.61); ON + ponto troca.
  await tocar(page, 'ON', 'dot');
}

async function executar(page: Page, c: Caso) {
  await entrar(page);
  const s = c.setup;
  if (s.fix !== null && s.fix !== 2) await tocar(page, 'f', String(s.fix));
  if (s.modo === 'BEG') await tocar(page, 'g', '7');
  if (s.data === 'DMY') await tocar(page, 'g', '4');
  if (s.flagC) await tocar(page, 'STO', 'EEX');
  const porIdx = new Map<number, typeof c.esperados>();
  c.esperados.forEach((e) => porIdx.set(e.apos_token_indice, [...(porIdx.get(e.apos_token_indice) ?? []), e]));
  let prefixo: 'f' | 'g' | null = null;
  for (let k = 0; k < c.teclas.length; k++) {
    const tok = c.teclas[k];
    await tocar(page, ...idsDoToken(tok, prefixo));
    prefixo = tok === 'f' ? 'f' : tok === 'g' ? 'g' : null;
    for (const e of porIdx.get(k) ?? []) {
      if (c.id.startsWith('APA-')) continue;
      await expect(visor(page), `${c.id} após token #${k} "${tok}" (manual: ${e.nota ?? ''})`).toHaveText(aceitos(e.visor));
    }
  }
}

// ------------------------------------------------------------ seleção dos casos (a partir do JSON)
const CASOS = JSON.parse(readFileSync(fileURLToPath(new URL('../../../core/tests/hp12c/__auditoria__/casos-manual.json', import.meta.url)), 'utf8')) as Caso[];
const simples = (c: Caso) => !c.setup.pre_requisito && Object.keys(c.setup.registradores ?? {}).length === 0 && !c.id.startsWith('APA-') && c.teclas.length > 0;
const passa = (c: Caso) => !motivoPendente(c) && !FALHAS_CONHECIDAS[c.id]; // a suíte do core já prova que os demais batem no motor
const tem = (c: Caso, ...tk: string[]) => tk.some((t) => c.teclas.includes(t));

/** [rótulo da família/função, predicado] — pelo menos 1 caso do manual para cada. */
const COBERTURA: [string, (c: Caso) => boolean][] = [
  ['TVM (PMT/PV/FV/n/i)', (c) => c.funcao === 'TVM'],
  ['TVM (2º exemplo)', (c) => c.funcao === 'TVM' && c.pagina_pdf >= 41],
  ['BEG', (c) => tem(c, 'BEG')],
  ['12× / 12÷', (c) => tem(c, '12x') && tem(c, '12div')],
  ['NPV', (c) => c.funcao === 'NPV'],
  ['IRR', (c) => tem(c, 'IRR')],
  ['AMORT', (c) => c.funcao === 'AMORT'],
  ['DATE', (c) => tem(c, 'DATE')],
  ['ΔDYS', (c) => tem(c, 'DDYS')],
  ['DB', (c) => tem(c, 'DB')],
  ['estatística Σ+ / x̄ / s', (c) => c.funcao === 'STAT' && tem(c, 'SIGMA+')],
  ['estatística ŷ,r / x̂,r / x̄w', (c) => tem(c, 'YHAT_R', 'XHAT_R', 'XW')],
  ['%', (c) => c.funcao === 'PCT' && tem(c, '%')],
  ['%T', (c) => tem(c, '%T')],
  ['Δ%', (c) => tem(c, 'DELTA%')],
  ['matemática (yˣ/√x/eˣ/LN/n!/INTG/FRAC/1/x)', (c) => c.funcao === 'MATH'],
  ['pilha (x≷y, R↓, LSTx, ENTER)', (c) => c.funcao === 'STACK' || tem(c, 'RDOWN', 'LSTx')],
  ['STO/RCL', (c) => c.funcao === 'REG' || (tem(c, 'STO') && tem(c, 'RCL'))],
  ['FIX', (c) => c.funcao === 'FMT'],
  ['CLEAR (REG/FIN/Σ)', (c) => tem(c, 'CLEAR_REG', 'CLEAR_FIN', 'CLEAR_SIGMA')],
  ['Error 0 (÷0)', (c) => c.funcao === 'ERRO' && c.esperados.some((e) => e.visor === 'Error 0')],
  ['Error 2 (estatística)', (c) => c.funcao === 'ERRO' && c.esperados.some((e) => e.visor === 'Error 2')],
  ['Error 5 (juros compostos)', (c) => c.funcao === 'ERRO' && c.esperados.some((e) => e.visor === 'Error 5')],
  ['Error 8 (data)', (c) => c.funcao === 'ERRO' && c.esperados.some((e) => e.visor === 'Error 8')],
  ['modo C', (c) => c.funcao === 'MODO_C'],
];

const escolhidos = new Map<string, { c: Caso; rotulo: string }>();
for (const [rotulo, pred] of COBERTURA) {
  const cand = CASOS.map(aplicarErrata).filter((c) => simples(c) && pred(c));
  const pick = cand.filter((c) => passa(c) && !escolhidos.has(c.id) && !motivoPendente(c)).sort((a, b) => a.teclas.length - b.teclas.length)[0]
    ?? cand.filter((c) => !motivoPendente(c) && !escolhidos.has(c.id)).sort((a, b) => a.teclas.length - b.teclas.length)[0];
  if (pick) escolhidos.set(pick.id, { c: pick, rotulo });
}
// um representante de cada grupo corrigido no Estágio 3 (regressão) e os dois casos que seguem abertos (test.fail)
for (const id of ['S3-p46-01', 'S4-p62-01', 'S6-p85-02', 'S6-p84-01', 'S5-p75-01', 'APC-p187-13', 'APC-p186-18', 'S6-p85-01', 'APC-p188-02']) {
  const c = CASOS.map(aplicarErrata).find((x) => x.id === id);
  if (c && !escolhidos.has(id)) escolhidos.set(id, { c, rotulo: FALHAS_CONHECIDAS[id] ? `falha aberta ${FALHAS_CONHECIDAS[id].grupo}` : 'corrigido no Estágio 3' });
}

test.describe('Auditoria 12C · E2E pela UI (casos do manual)', () => {
  test.use({ viewport: { width: 844, height: 390 } });
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(MOCK_OK);
    await page.route(/\/api\/.*/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  });

  for (const { c, rotulo } of escolhidos.values()) {
    test(`${rotulo} · ${c.id} · p. ${c.pagina_pdf} (PDF) — ${c.descricao.slice(0, 70)}`, async ({ page }) => {
      const k = FALHAS_CONHECIDAS[c.id];
      if (k) test.fail(true, `falha aberta (${k.grupo}) — ver triagem.md`);
      await executar(page, c);
    });
  }

  // funções ainda não implementadas: um caso do manual por família, pulado com o motivo
  const vistos = new Set<string>();
  for (const c of CASOS.map(aplicarErrata)) {
    const motivo = motivoPendente(c);
    if (!motivo || vistos.has(c.funcao) || c.teclas.length === 0) continue;
    vistos.add(c.funcao);
    test.skip(`${c.id} · ${c.funcao} — ${motivo}`, async () => {});
  }

  // SL e SOYD só aparecem em exemplos de programação no manual; aqui o valor vem do Apêndice (fórmula p. 71–73)
  test('SL e SOYD pela UI: n=5, PV=1.000, FV=100, ano 1 → SL 180,00 e SOYD 300,00 (fórmulas p. 71–73)', async ({ page }) => {
    await entrar(page);
    await tocar(page, '5', 'n', '1', '0', '0', '0', 'PV', '1', '0', '0', 'FV', '1', 'f', 'pt');
    await expect(visor(page)).toHaveText('180,00');
    await tocar(page, 'xy');
    await expect(visor(page)).toHaveText('720,00'); // valor depreciável remanescente
    await tocar(page, '1', 'f', 'dp');
    await expect(visor(page)).toHaveText('300,00');
  });

  test('indicadores do visor: BEGIN (g 7/g 8), D.MY (g 4/g 5) e f/g acendem e apagam', async ({ page }) => {
    await entrar(page);
    await tocar(page, 'g', '7');
    await expect(page.locator('[data-ind="BEGIN"]')).toHaveAttribute('data-on', 'true');
    await tocar(page, 'g', '8');
    await expect(page.locator('[data-ind="BEGIN"]')).toHaveAttribute('data-on', 'false');
    await tocar(page, 'g', '4');
    await expect(page.locator('[data-ind="D.MY"]')).toHaveAttribute('data-on', 'true');
    await tocar(page, 'g', '5');
    await expect(page.locator('[data-ind="D.MY"]')).toHaveAttribute('data-on', 'false');
    await tocar(page, 'f');
    await expect(page.locator('[data-ind="f"]')).toHaveAttribute('data-on', 'true');
    await tocar(page, 'g');
    await expect(page.locator('[data-ind="f"]')).toHaveAttribute('data-on', 'false');
    await expect(page.locator('[data-ind="g"]')).toHaveAttribute('data-on', 'true');
  });

  test('modo C: STO EEX acende o indicador C e outro STO EEX apaga', async ({ page }) => {
    await entrar(page);
    await tocar(page, 'STO', 'EEX');
    await expect(page.locator('[data-ind="C"]')).toHaveAttribute('data-on', 'true');
    await tocar(page, 'STO', 'EEX');
    await expect(page.locator('[data-ind="C"]')).toHaveAttribute('data-on', 'false');
  });

  test('erro: ÷0 mostra Error 0; a tecla seguinte só limpa o erro (p. 77)', async ({ page }) => {
    await entrar(page);
    await tocar(page, '5', 'ENTER', '0', 'div');
    await expect(visor(page)).toHaveText('Error 0');
    await tocar(page, '7');
    await expect(visor(page)).not.toHaveText(/Error/);
  });
});
