/**
 * Motores contra valores publicados por fora do projeto.
 *   Banco Central, Calculadora do Cidadão (consulta de 22/12/2026 e exemplos da própria página)
 *   New York Fed: média de 30 dias da SOFR
 *   Microsoft: exemplos das funções XVPL e XTIR do Excel
 *   Hull, Options, Futures and Other Derivatives: Black-Scholes e gregas
 *   Receita Federal: exemplo de IRPF mensal de 2026
 */

import { describe, it, expect } from 'vitest';
import {
  AmortizationSystem, blackScholes, Calculadora12C, calculate, CalculationInput, DayCountBasis, IndexType,
  irpfMensalProgressivo, ThesisType,
} from '../src';

const d = (s: string) => { const [a, m, dia] = s.split('-').map(Number); return new Date(a, m - 1, dia); };
const calcular = (x: Partial<CalculationInput>) =>
  calculate({ initialAmount: 100_000, indexType: IndexType.PREFIXADA, dayCountBasis: DayCountBasis.DC365, ...x } as CalculationInput);

describe('Calculadora do Cidadão (Bacen)', () => {
  it('financiamento de R$ 100.000 em 48 meses a 1% a.m.: prestação de R$ 2.633,38', () => {
    const r = calcular({
      thesisType: ThesisType.FLUXO_COMPLETO, numberOfPeriods: 48, amortizationSystem: AmortizationSystem.PRICE,
      remunerationRate: (1.01 ** 12 - 1) * 100, startDate: d('2025-01-02'), endDate: d('2029-01-02'),
    }).fullFlowResult!;
    expect(r.rows[0].totalPayment.toFixed(2)).toBe('2633.38');
    // O Bacen soma prestações já arredondadas (R$ 126.402,24); o site soma as exatas.
    expect(Math.abs(r.totalPayments - 126402.24)).toBeLessThan(48 * 0.005);
  });

  const visor = (seq: string) => {
    const c = new Calculadora12C();
    for (const t of seq.split(' ')) {
      if (/^[\d.]+$/.test(t)) for (const ch of t) c.tecla(ch);
      else c.tecla(t);
    }
    return Number(c.estado().pilha.x);
  };
  it.each([
    ['prestação', '48 n 1 i 100000 PV PMT', -2633.38],
    ['nº de meses (R$ 2.000, 1% a.m., R$ 261,50)', '1 i 2000 PV 261.5 CHS PMT n', 8],
    ['valor futuro de R$ 5.000 em 12 meses a 0,16%', '12 n 0.16 i 5000 CHS PV FV', 5096.85],
    ['36 depósitos de R$ 500 a 0,2%, no início do mês', 'g BEG 36 n 0.2 i 500 CHS PMT FV', 18681.81],
  ])('12C: %s', (_nome, teclas, esperado) => {
    expect(visor(teclas)).toBeCloseTo(esperado, 2);
  });
});

describe('SOFR (New York Fed)', () => {
  it('média composta de 30 dias publicada em 02/01/2025: 4,51928%', () => {
    const taxas: [string, number][] = [
      ['2024-12-03', 4.64], ['2024-12-04', 4.59], ['2024-12-05', 4.59], ['2024-12-06', 4.6], ['2024-12-09', 4.63],
      ['2024-12-10', 4.64], ['2024-12-11', 4.62], ['2024-12-12', 4.62], ['2024-12-13', 4.6], ['2024-12-16', 4.65],
      ['2024-12-17', 4.62], ['2024-12-18', 4.57], ['2024-12-19', 4.3], ['2024-12-20', 4.3], ['2024-12-23', 4.31],
      ['2024-12-24', 4.4], ['2024-12-26', 4.53], ['2024-12-27', 4.46], ['2024-12-30', 4.37], ['2024-12-31', 4.49],
    ];
    const r = calcular({
      indexType: IndexType.SOFR, dayCountBasis: DayCountBasis.DC360, startDate: d('2024-12-03'), endDate: d('2025-01-02'),
      indexData: taxas.map(([dia, value]) => ({ date: d(dia), value })),
    });
    expect((r.accumulatedFactor - 1) * (360 / 30) * 100).toBeCloseTo(4.51928, 5);
  });
});

describe('VPL e TIR com datas (Excel)', () => {
  it('XVPL a 9% = 2.086,65 e XTIR = 37,34%', () => {
    const fluxos: [string, number][] = [
      ['2008-01-01', -10000], ['2008-03-01', 2750], ['2008-10-30', 4250], ['2009-02-15', 3250], ['2009-04-01', 2750],
    ];
    const r = calcular({
      thesisType: ThesisType.VALOR_PRESENTE, discountRate: 9, startDate: d('2008-01-01'), endDate: d('2009-04-01'),
      referenceDate: d('2008-01-01'), cashFlows: fluxos.map(([dia, amount], i) => ({ id: String(i), date: d(dia), amount })),
    });
    expect(r.finalAmount).toBeCloseTo(2086.647602, 5);
    expect(r.dcfResult!.irr).toBeCloseTo(37.33625, 4);
  });
});

describe('Black-Scholes (Hull)', () => {
  const base = { dividendYield: 0, riskFreeRate: 0.1, volatility: 0.2, spot: 42, strike: 40, timeYears: 0.5 };
  it('S = 42, K = 40, r = 10%, vol 20%, 6 meses: call 4,76 e put 0,81', () => {
    expect(blackScholes({ ...base, optionType: 'CALL' }).price).toBeCloseTo(4.76, 2);
    expect(blackScholes({ ...base, optionType: 'PUT' }).price).toBeCloseTo(0.81, 2);
  });
  it('opção sobre índice com dividendos de 3%: 51,83', () => {
    const r = blackScholes({ spot: 930, strike: 900, timeYears: 2 / 12, riskFreeRate: 0.08, dividendYield: 0.03, volatility: 0.2, optionType: 'CALL' });
    expect(r.price).toBeCloseTo(51.83, 2);
  });
  it('gregas de S = 49, K = 50, r = 5%, vol 20%, 20 semanas', () => {
    const g = blackScholes({ spot: 49, strike: 50, timeYears: 0.3846, riskFreeRate: 0.05, dividendYield: 0, volatility: 0.2, optionType: 'CALL' });
    expect(g.delta).toBeCloseTo(0.522, 3);
    expect(g.gamma).toBeCloseTo(0.066, 3);
    expect(g.theta * 365).toBeCloseTo(-4.31, 2);
    expect(g.vega * 100).toBeCloseTo(12.1, 1);
    expect(g.rho * 100).toBeCloseTo(8.91, 2);
  });
});

describe('IRPF mensal de 2026 (Receita Federal)', () => {
  it('rendimento de R$ 6.000,00: imposto de R$ 394,54; de R$ 4.500,00: zero', () => {
    expect(irpfMensalProgressivo(6000)).toBeCloseTo(394.54, 2);
    expect(irpfMensalProgressivo(4500)).toBe(0);
  });
});
