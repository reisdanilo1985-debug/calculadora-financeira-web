/**
 * Taxa 0% é entrada válida (antes os guardas `!taxa` a rejeitavam como "não informada").
 * Price vira parcela fixa = principal/n; SAC e Bullet sem juros; VP = soma dos fluxos.
 */
import { describe, it, expect } from 'vitest';
import { calculate } from '../src/services/CalculationEngine';
import { AmortizationSystem, CalculationInput, DayCountBasis, IndexType, ThesisType } from '../src/models/types';

function t4(sistema: AmortizationSystem, taxa: number | undefined, n = 12): CalculationInput {
  return {
    initialAmount: 12000,
    startDate: new Date(2025, 0, 15),
    endDate: new Date(2025, 0, 15),
    indexType: IndexType.PREFIXADA,
    dayCountBasis: DayCountBasis.DC365,
    thesisType: ThesisType.FLUXO_COMPLETO,
    amortizationSystem: sistema,
    remunerationRate: taxa,
    numberOfPeriods: n,
  };
}

describe('Fluxo Completo com taxa 0', () => {
  for (const sis of [AmortizationSystem.PRICE, AmortizationSystem.SAC, AmortizationSystem.BULLET]) {
    it(`${sis}: sem juros, saldo final 0`, () => {
      const ff = calculate(t4(sis, 0)).fullFlowResult!;
      expect(ff.totalInterest).toBe(0);
      expect(ff.totalPayments).toBeCloseTo(12000, 8);
      expect(ff.rows[ff.rows.length - 1].closingBalance).toBeCloseTo(0, 8);
    });
  }
  it('Price: parcela = principal / n', () => {
    const ff = calculate(t4(AmortizationSystem.PRICE, 0, 12)).fullFlowResult!;
    for (const r of ff.rows) expect(r.totalPayment).toBeCloseTo(1000, 8);
  });
  it('ausente, NaN e negativa continuam rejeitadas', () => {
    expect(() => calculate(t4(AmortizationSystem.PRICE, undefined))).toThrow(/Taxa de remuneração/);
    expect(() => calculate(t4(AmortizationSystem.PRICE, NaN))).toThrow(/Taxa de remuneração/);
    expect(() => calculate(t4(AmortizationSystem.PRICE, -1))).toThrow(/Taxa de remuneração/);
  });
});

describe('Valor Presente com taxa de desconto 0', () => {
  const base = (taxa: number | undefined): CalculationInput => ({
    initialAmount: 0,
    startDate: new Date(2025, 0, 1),
    endDate: new Date(2025, 0, 1),
    indexType: IndexType.PREFIXADA,
    dayCountBasis: DayCountBasis.DC365,
    thesisType: ThesisType.VALOR_PRESENTE,
    referenceDate: new Date(2025, 0, 1),
    discountRate: taxa,
    cashFlows: [
      { id: 'a', date: new Date(2025, 6, 1), amount: 500 },
      { id: 'b', date: new Date(2026, 0, 1), amount: 700 },
    ],
  });
  it('VP = soma dos fluxos', () => {
    const r = calculate(base(0));
    expect(r.dcfResult!.totalPV).toBeCloseTo(1200, 8);
  });
  it('ausente continua rejeitada', () => {
    expect(() => calculate(base(undefined))).toThrow(/Taxa de desconto/);
  });
});
