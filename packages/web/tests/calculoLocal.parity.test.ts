import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { dependeDeIndice } from '@correcao/core';
import { calcularLocal, calcularLocalResposta, podeCalcularLocal } from '../src/lib/calculoLocal';
import { mensagemErro } from '../src/lib/erros';

// A rota do servidor é montada de verdade; só os serviços de índice (SQLite/BCB/FRED) são trocados.
// Teses testadas aqui não os usam — o mock só evita carregar o better-sqlite3 nativo.
vi.mock('../../api/src/services/BCBService', () => ({ getIndexDataWithCache: vi.fn(async () => ({ data: [] })) }));
vi.mock('../../api/src/services/FREDService', () => ({ getSOFRWithCache: vi.fn(async () => ({ data: [] })) }));

let server: Server;
let base: string;

beforeAll(async () => {
  const { calculateRouter } = await import('../../api/src/routes/calculate');
  const app = express();
  app.use(express.json());
  app.use('/api/calcular', calculateRouter);
  await new Promise<void>((ok) => {
    server = app.listen(0, '127.0.0.1', ok);
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((ok) => server.close(() => ok())));

async function viaRota(payload: unknown) {
  const r = await fetch(`${base}/api/calcular`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return { status: r.status, body: await r.json() };
}

const A_A_1PM = 12.682503013196978; // 1% a.m. em a.a. (mesma conversão da UI)
const fluxo = (sistema: string, n: number, extra: object = {}) => ({
  thesisType: 'FLUXO_COMPLETO',
  initialAmount: 100000,
  startDate: '2025-01-01',
  endDate: '2025-01-01',
  indexType: 'PREFIXADA',
  dayCountBasis: 365,
  amortizationSystem: sistema,
  remunerationRate: A_A_1PM,
  numberOfPeriods: n,
  installmentPeriodicity: 'MONTHLY',
  currency: 'BRL',
  ...extra,
});
const vp = (extra: object = {}) => ({
  thesisType: 'VALOR_PRESENTE',
  startDate: '2025-01-01',
  indexType: 'PREFIXADA',
  dayCountBasis: 365,
  discountRate: 12,
  referenceDate: '2025-01-01',
  cashFlows: [
    { date: '2025-07-01', amount: 500 },
    { date: '2026-01-01', amount: 500 },
    { date: '2026-07-01', amount: 500 },
  ],
  ...extra,
});

const casos: [string, unknown][] = [
  ['Price 12', fluxo('PRICE', 12)],
  ['SAC 12', fluxo('SAC', 12)],
  ['Bullet 12', fluxo('BULLET', 12)],
  ['Price 360', fluxo('PRICE', 360)],
  ['SAC 360', fluxo('SAC', 360)],
  ['Price trimestral', fluxo('PRICE', 8, { installmentPeriodicity: 'QUARTERLY' })],
  ['Price semestral com carência', fluxo('PRICE', 10, { installmentPeriodicity: 'SEMIANNUAL', gracePeriod: { type: 'JUROS_PAGOS', endDate: '2025-07-01' } })],
  ['SAC anual, fim de mês', fluxo('SAC', 5, { startDate: '2025-01-31', installmentPeriodicity: 'ANNUAL' })],
  ['Price taxa zero', fluxo('PRICE', 12, { remunerationRate: 0 })],
  ['Price com data ISO com hora', fluxo('PRICE', 6, { startDate: '2025-01-03T12:00:00' })],
  ['VP base 365', vp()],
  ['VP base 252', vp({ dayCountBasis: 252 })],
  ['VP base 360', vp({ dayCountBasis: 360 })],
  ['VP taxa 0', vp({ discountRate: 0 })],
  ['VP com saída (VPL/TIR)', vp({ cashFlows: [{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 1200 }] })],
  ['VP com perpetuidade', vp({ perpetuity: { growthRate: 2, periodicity: 'ANNUAL' } })],
  ['Prefixada 252', { initialAmount: 10000, startDate: '2025-01-02', endDate: '2025-12-30', indexType: 'PREFIXADA', dayCountBasis: 252, prefixedRate: 12 }],
  ['Prefixada com amortização', { initialAmount: 10000, startDate: '2025-01-02', endDate: '2025-12-30', indexType: 'PREFIXADA', dayCountBasis: 360, prefixedRate: 10, amortizations: [{ date: '2025-06-02', type: 'FIXED', value: 2000 }] }],
  // erros (mesmo status e mesma mensagem)
  ['erro: payload sem startDate', { thesisType: 'FLUXO_COMPLETO' }],
  ['erro: tipo errado', { ...fluxo('PRICE', 12), initialAmount: 'cem mil' }],
  ['erro: data inválida', fluxo('PRICE', 12, { startDate: '31/02/2025' })],
  ['erro: Fluxo sem principal', fluxo('PRICE', 12, { initialAmount: 0 })],
  ['erro: Fluxo sem nº de parcelas', fluxo('PRICE', 0)],
  ['erro: sistema ausente', fluxo('', 12, { amortizationSystem: undefined })],
  ['erro: carência fora da periodicidade', fluxo('PRICE', 12, { gracePeriod: { type: 'JUROS_PAGOS', endDate: '2025-02-15' } })],
  ['erro: VP sem fluxos', vp({ cashFlows: [] })],
  ['erro: VP sem taxa', vp({ discountRate: undefined })],
  ['erro: VP fluxo antes da referência', vp({ referenceDate: '2026-02-01' })],
  ['erro: VP perpetuidade com taxa <= crescimento', vp({ perpetuity: { growthRate: 15, periodicity: 'ANNUAL' } })],
];

describe('cálculo local × rota POST /api/calcular (mesmas entradas, mesma resposta)', () => {
  it.each(casos)('%s', async (_nome, payload) => {
    const rota = await viaRota(payload);
    const local = await calcularLocalResposta(payload);
    expect(local).not.toBeNull();
    expect(local!.status).toBe(rota.status);
    expect(local!.body).toEqual(rota.body); // igualdade profunda: mesmos números, mesmas datas ISO, mesmos campos
  });

  it('casos de sucesso retornam 200 com números reais (não é igualdade de erros)', async () => {
    for (const [nome, payload] of casos.filter(([n]) => !n.startsWith('erro'))) {
      const r = await calcularLocalResposta(payload);
      expect(r!.status, nome).toBe(200);
    }
  });

  it('o JSON do local é byte a byte o da rota (ordem de campos incluída)', async () => {
    for (const [, payload] of casos.slice(0, 18)) {
      const rota = await viaRota(payload);
      const local = await calcularLocalResposta(payload);
      expect(JSON.stringify(local!.body)).toBe(JSON.stringify(rota.body));
    }
  });

  it('teses que dependem de índice não calculam localmente', async () => {
    const cdi = { initialAmount: 1000, startDate: '2025-01-02', endDate: '2025-02-03', indexType: 'CDI', dayCountBasis: 252 };
    expect(podeCalcularLocal(cdi as any)).toBe(false);
    expect(await calcularLocalResposta(cdi)).toBeNull();
    await expect(calcularLocal(cdi as any)).rejects.toThrow(/precisa de internet/);
  });

  it('predicado da UI = dependeDeIndice do core', () => {
    const amostras = [...casos.map(([, p]) => p), { initialAmount: 1, startDate: '2025-01-02', endDate: '2025-01-03', indexType: 'IPCA', dayCountBasis: 360 }, { initialAmount: 1, startDate: '2025-01-02', endDate: '2025-01-03', indexType: 'SOFR', dayCountBasis: 360, thesisType: 'CORRECAO_COM_JUROS' }];
    for (const p of amostras as any[]) expect(podeCalcularLocal(p), JSON.stringify(p).slice(0, 60)).toBe(!dependeDeIndice(p));
  });

  it('erro local chega como erro de API (mesma mensagem ao usuário)', async () => {
    const ruim = fluxo('PRICE', 12, { initialAmount: 0 });
    const rota = await viaRota(ruim);
    await expect(calcularLocal(ruim as any)).rejects.toSatisfy((e: unknown) => mensagemErro(e) === rota.body.error);
  });
});

describe('valores de referência do core (auditoria/core-obtido.json)', () => {
  it('Price/SAC 12 e 360 parcelas e VP', async () => {
    const ref = (await import('../../../../scripts/auditoria/saidas/core-obtido.json')).default as any;
    for (const [chave, sist, n] of [['ff_PRICE_12', 'PRICE', 12], ['ff_SAC_12', 'SAC', 12], ['ff_PRICE_360', 'PRICE', 360], ['ff_SAC_360', 'SAC', 360]] as const) {
      const r = await calcularLocal(fluxo(sist, n, { remunerationRate: ref.aa_equiv }) as any);
      const f = r.fullFlowResult!;
      expect(f.totalInterest, chave).toBeCloseTo(ref[chave].totalInterest, 6);
      expect(f.totalPayments, chave).toBeCloseTo(ref[chave].totalPayments, 6);
      expect(f.rows[0].totalPayment, chave).toBeCloseTo(ref[chave].first.totalPayment, 6);
      expect(f.rows.at(-1)!.totalPayment, chave).toBeCloseTo(ref[chave].last.totalPayment, 6);
    }
    const um = await calcularLocal(vp({ cashFlows: [{ date: '2026-01-01', amount: 1000 }] }) as any);
    expect((um as any).dcfResult.totalPV).toBeCloseTo(ref.vp_1fluxo_365.totalPV, 9);
  });
});
