import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Mocks determinísticos da API para a auditoria de layout (nenhuma chamada sai para a rede externa).
 * - GETs de dados de mercado (BCB, Yahoo, Damodaran…) → dados SINTÉTICOS fixos abaixo / em fixtures/;
 * - POSTs de cálculo puro (core) → seguem para a API local do e2e (tests/e2e/api-server.cjs), que é
 *   determinística; quando o cálculo depende de índice externo (Comparador), a resposta é sintética.
 */
const AQUI = dirname(fileURLToPath(import.meta.url));
const fixture = (nome: string) => readFileSync(join(AQUI, 'fixtures', nome), 'utf8');

/** Relógio fixo do teste (datas padrão dos formulários, "hoje" do app). */
export const AGORA = new Date('2026-12-01T12:00:00-03:00');

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: typeof body === 'string' ? body : JSON.stringify(body) });

const diasUteis = (inicio: string, n: number) => {
  const out: string[] = [];
  const d = new Date(`${inicio}T12:00:00Z`);
  while (out.length < n) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
};
const DIAS = diasUteis('2026-11-02', 21);
const serie = (base: number, passo: number) => DIAS.map((d, i) => ({ d, v: +(base + Math.sin(i / 3) * passo + i * passo / 10).toFixed(4) }));

export const PTAX = (() => {
  const s = serie(5.31, 0.05);
  const quotes = s.map(({ d, v }) => ({ date: `${d}T00:00:00`, buyRate: +(v - 0.0006).toFixed(4), sellRate: v, bulletinType: 'Fechamento', timestamp: `${d}T13:09:00` }));
  const vendas = quotes.map((q) => q.sellRate);
  const media = (xs: number[]) => +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(4);
  const ult = quotes[quotes.length - 1];
  return {
    currency: 'USD', periodStart: DIAS[0], periodEnd: DIAS[DIAS.length - 1], bulletinType: 'Fechamento',
    averageBuyRate: media(quotes.map((q) => q.buyRate)), averageSellRate: media(vendas),
    minSellRate: Math.min(...vendas), minSellDate: DIAS[vendas.indexOf(Math.min(...vendas))],
    maxSellRate: Math.max(...vendas), maxSellDate: DIAS[vendas.indexOf(Math.max(...vendas))],
    businessDays: quotes.length, lastQuoteBuy: ult.buyRate, lastQuoteSell: ult.sellRate, lastQuoteDate: DIAS[DIAS.length - 1], quotes,
  };
})();

const MOEDAS_CAMBIO: Record<string, number> = { USD: 5.31, EUR: 5.74, GBP: 6.71, JPY: 0.0352, CHF: 6.02, CNY: 0.733 };
const LATEST = Object.entries(MOEDAS_CAMBIO).map(([currency, rate]) => ({ currency, rate, date: DIAS[DIAS.length - 1] }));
const ratesPara = (moedas: string[]) => moedas.map((c) => ({ currency: c, count: DIAS.length, data: serie(MOEDAS_CAMBIO[c] ?? 1, (MOEDAS_CAMBIO[c] ?? 1) / 100).map(({ d, v }) => ({ date: d, sellValue: v })) }));
const summaryPara = (moedas: string[]) => moedas.map((c) => {
  const b = MOEDAS_CAMBIO[c] ?? 1;
  return { currency: c, periodStart: DIAS[0], periodEnd: DIAS[DIAS.length - 1], averageRate: b * 1.004, minRate: b * 0.98, minRateDate: DIAS[3], maxRate: b * 1.03, maxRateDate: DIAS[15], crossRateUSD: b / 5.31 };
});

const PULSE = [
  { symbol: 'USDBRL=X', name: 'USD/BRL', price: 5.3121, change: 0.021, changePercent: 0.4, currency: 'BRL', type: 'price' },
  { symbol: '^BVSP', name: 'Ibovespa', price: 128734.5, change: -512.3, changePercent: -0.4, currency: 'BRL', type: 'index' },
  { symbol: 'BR10YT=RR', name: 'BR 10Y', price: 12.87, change: 0.05, changePercent: 0.39, currency: 'BRL', type: 'yield' },
  { symbol: '^GSPC', name: 'S&P 500', price: 6021.4, change: 12.2, changePercent: 0.2, currency: 'USD', type: 'index' },
];

const CACHE_STATUS = ['CDI', 'SELIC_META', 'SELIC_OVER', 'IPCA', 'IGPM', 'INCC', 'INPC', 'IPCA_E', 'IPCA_15', 'IGP_DI', 'IPC_FIPE', 'TR', 'SOFR'].map((indexType, i) => ({
  indexType, lastDate: i < 3 ? '2026-11-30' : '2026-10-01', totalRecords: 1000 + i * 137, lastUpdated: '2026-12-01 08:00:00', fetchedAt: '2026-12-01T11:00:00.000Z',
}));

/** Resultado sintético do Comparador (os cenários padrão usam CDI/IPCA, que exigem séries do BCB). */
export const COMPARACAO = (() => {
  const pts = (taxaMes: number) => Array.from({ length: 13 }, (_, i) => ({ date: `${2025 + Math.floor((11 + i) / 12)}-${String(((11 + i) % 12) + 1).padStart(2, '0')}-01`, variationPct: +((Math.pow(1 + taxaMes, i) - 1) * 100).toFixed(4), isProjected: i > 11 }));
  const cen = (label: string, indexType: string, taxaMes: number) => ({ label, indexType, finalAmount: +(100000 * Math.pow(1 + taxaMes, 12)).toFixed(2), variationPercent: +((Math.pow(1 + taxaMes, 12) - 1) * 100).toFixed(4), accumulatedFactor: +Math.pow(1 + taxaMes, 12).toFixed(8), hasProjections: false, points: pts(taxaMes) });
  return {
    initialAmount: 100000, startDate: '2025-12-01', endDate: '2026-12-01', currency: 'BRL',
    scenarios: [cen('CDI 100%', 'CDI', 0.0105), cen('IPCA + 6% a.a.', 'IPCA', 0.0093), cen('Pré-fixada 13,5% a.a.', 'PREFIXADO', 0.0106)],
  };
})();

export interface OpcoesMock {
  /** Status HTTP para o POST /calcular (ex.: 500 → estado de erro). */
  erroCalcular?: number;
  /** Falha (abort) nas consultas de PTAX/Câmbio → estado de erro de rede. */
  erroDados?: boolean;
  /** POST /calcular responde 422 pedindo premissas futuras (abre o FuturePremisesModal). */
  premissas422?: boolean;
  /** Comparador: um cenário pede premissas futuras (abre o ComparadorPremisesModal). */
  comparadorPremissas?: boolean;
}

/** Instala as rotas /api/** da auditoria. */
export async function mockarApi(page: Page, op: OpcoesMock = {}) {
  const premissas = fixture('premissas.json');
  const setores = fixture('wacc-setores.json');
  const paises = fixture('wacc-paises.json');
  const parametros = fixture('wacc-parametros.json');
  const perfis = fixture('aposentadoria-perfis.json');
  // Cálculos que buscam série no Banco Central: resposta gravada (séries até 09/2026).
  const comSerie = JSON.parse(fixture('calculos-com-serie.json')) as Record<string, unknown>;

  // Determinismo: nenhuma requisição sai da máquina (CDN, fontes, Yahoo…): só localhost passa.
  await page.route((u) => !/^(localhost|127\.0\.0\.1)$/.test(u.hostname), (route) => route.abort('blockedbyclient'));

  await page.route(/\/api\//, async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^.*?\/api/, '');
    const metodo = req.method();
    const moedas = (url.searchParams.get('currencies') ?? 'USD').split(',').filter(Boolean);

    if (op.erroDados && /^\/exchange\/(ptax\/cotacao|rates|summary)/.test(p)) return route.abort('failed');
    if (metodo === 'GET') {
      if (p === '/exchange/ptax/cotacao') return route.fulfill(json(PTAX));
      if (p === '/exchange/ptax/moedas') return route.fulfill(json([{ simbolo: 'USD', nomeFormatado: 'Dólar dos Estados Unidos', tipoMoeda: 'A' }, { simbolo: 'EUR', nomeFormatado: 'Euro', tipoMoeda: 'B' }]));
      if (p === '/exchange/latest') return route.fulfill(json(LATEST));
      if (p === '/exchange/rates') return route.fulfill(json(ratesPara(moedas)));
      if (p === '/exchange/summary') return route.fulfill(json(summaryPara(moedas)));
      if (p === '/market/pulse') return route.fulfill(json(PULSE));
      if (p === '/indices/cache/status') return route.fulfill(json(CACHE_STATUS));
      if (p === '/tesouraria/premissas') return route.fulfill(json(premissas));
      if (p === '/wacc/setores') return route.fulfill(json(setores));
      if (p === '/wacc/paises') return route.fulfill(json(paises));
      if (p === '/wacc/parametros-mercado') return route.fulfill(json(parametros));
      if (p === '/retirement/perfis') return route.fulfill(json(perfis));
      if (p.startsWith('/options/underlying/')) return route.fulfill(json({ symbol: 'PETR4', price: 37.42, currency: 'BRL', timestamp: AGORA.toISOString(), source: 'sintético', delayed: true }));
      if (p.startsWith('/calcular/premissas-necessarias')) return route.fulfill(json({ needsPremises: false }));
      if (p.startsWith('/indices/')) return route.fulfill(json([]));
      return route.fulfill(json([]));
    }
    // POST
    if (p === '/calcular' && op.erroCalcular) return route.fulfill(json({ error: 'Falha sintética do servidor (auditoria de layout).' }, op.erroCalcular));
    if (p === '/calcular' && op.premissas422) return route.fulfill(json({ error: 'Premissas futuras necessárias', premisesRequiredFrom: '2026-11-01', lastAvailableRate: 0.39, lastAvailableDate: '2026-10-01' }, 422));
    if (p === '/comparar/cenarios' && op.comparadorPremissas) {
      const [a, b, c] = COMPARACAO.scenarios;
      return route.fulfill(json({ ...COMPARACAO, scenarios: [a, { label: b.label, indexType: b.indexType, error: 'Premissas futuras necessárias', premisesRequiredFrom: '2026-11-01', lastAvailableDate: '2026-10-01', lastAvailableRate: 0.39 }, c] }));
    }
    if (p === '/comparar/cenarios') return route.fulfill(json(COMPARACAO));
    const calculo = p.match(/^\/tesouraria\/calc\/([\w-]+)$/)?.[1];
    if (calculo && comSerie[calculo]) return route.fulfill(json(comSerie[calculo]));
    // cálculos puros do core: API local do e2e
    return route.fallback();
  });
}
