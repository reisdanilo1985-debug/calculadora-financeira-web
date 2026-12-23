/** Convenções alternativas: opções em base 252, SOFR em ano de 365 dias e juros simples sobre o valor corrigido. */
import { describe, it, expect } from 'vitest';
import {
  calculate, DayCountBasis, IndexType, InterestType, ThesisType, countBusinessDays, simulateOptionsStrategy, sofrSpreadEay,
} from '../src';

const call = (rateConvention: 'EFETIVA_252' | 'CONTINUA' | undefined, riskFreeRate: number, expiry: string) => simulateOptionsStrategy({
  market: { symbol: 'X', spot: 42, valuationDate: '2026-01-05', riskFreeRate, rateConvention, dividendYield: 0, currency: 'BRL' },
  legs: [{ id: '1', symbol: 'C', instrument: 'OPTION', side: 'LONG', optionType: 'CALL', quantity: 1, multiplier: 1, strike: 40, expiry, premium: 1, impliedVolatility: 0.2 }],
  costs: { entry: { fixedPerOrder: 0, perContract: 0, percentNotional: 0 }, exit: { fixedPerOrder: 0, perContract: 0, percentNotional: 0 }, exercisePerContract: 0, includeExitCosts: false },
  grid: { spotMin: 30, spotMax: 50, spotSteps: 5, dateSteps: 2, volatilityShift: 0 },
}).legs[0];

/** Primeiro dia com exatamente 126 dias úteis desde 05/01/2026 (meio ano em base 252). */
const meioAno = (() => {
  const de = new Date(2026, 0, 5);
  for (const d = new Date(2026, 5, 1); ; d.setDate(d.getDate() + 1)) {
    if (countBusinessDays(de, d) === 126) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
})();

describe('opções com taxa efetiva em base 252', () => {
  it('reproduz a call de Hull (S 42, K 40, r 10% contínua, 20% de volatilidade, 6 meses) = 4,76', () => {
    // Hull, Options, Futures and Other Derivatives, exemplo de Black-Scholes: call de 4,76.
    // 10% contínua equivale a e^0,10 − 1 = 10,517% efetiva ao ano.
    expect(call('EFETIVA_252', Math.exp(0.1) - 1, meioAno).theoreticalPrice).toBeCloseTo(4.76, 2);
  });
  it('a mesma taxa digitada vale menos do que lida como contínua', () => {
    expect(call('EFETIVA_252', 0.144, '2026-07-06').theoreticalPrice).toBeLessThan(call('CONTINUA', 0.144, '2026-07-06').theoreticalPrice);
  });
  it('sem convenção informada, nada muda (contínua, 365 dias)', () => {
    expect(call(undefined, 0.1, '2026-07-06')).toEqual(call('CONTINUA', 0.1, '2026-07-06'));
  });
});

describe('SOFR + spread', () => {
  const caso = { sofrAa: 0.043, spreadAa: 0.015, dias: 90 };
  it('ano de 365 dias: 6,01%; ano de 360 dias: 5,93%', () => {
    expect(sofrSpreadEay({ ...caso, anoEfetivo: 365 }).eay).toBeCloseTo(Math.pow(1 + 0.058 / 4, 365 / 90) - 1, 12);
    expect((sofrSpreadEay({ ...caso, anoEfetivo: 365 }).eay * 100).toFixed(2)).toBe('6.01');
    expect((sofrSpreadEay({ ...caso, anoEfetivo: 360 }).eay * 100).toFixed(2)).toBe('5.93');
    expect(sofrSpreadEay(caso).eay).toBe(sofrSpreadEay({ ...caso, anoEfetivo: 360 }).eay);
  });
});

describe('juros simples', () => {
  const calcular = (simpleInterestBase?: 'ORIGINAL' | 'CORRIGIDO') => calculate({
    indexType: IndexType.PREFIXADA, prefixedRate: 10, dayCountBasis: DayCountBasis.DC365, initialAmount: 100000,
    startDate: new Date(2023, 0, 2), endDate: new Date(2024, 0, 2), indexData: [], amortizations: [],
    thesisType: ThesisType.CORRECAO_COM_JUROS, interestType: InterestType.SIMPLES, interestRate: 6, simpleInterestBase,
  } as any).finalAmount;
  it('sobre o original: 110.000 + 6% de 100.000; sobre o corrigido: 110.000 + 6% de 110.000', () => {
    expect(calcular()).toBeCloseTo(116000, 6);
    expect(calcular('ORIGINAL')).toBeCloseTo(116000, 6);
    expect(calcular('CORRIGIDO')).toBeCloseTo(116600, 6);
  });
});
