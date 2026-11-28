import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import Decimal from 'decimal.js';
import { calculate } from '../../core/src/services/CalculationEngine';
import { AmortizationSystem, DayCountBasis, GracePeriodType, IndexType, ThesisType } from '../../core/src/models/types';
import { montarCronograma } from '@/lib/cronograma';
import type { FullFlowResult } from '@/lib/api';

function motor(sistema: 'PRICE' | 'SAC' | 'BULLET', principal: number, taxaAa: number, n: number, graca?: { tipo: GracePeriodType; meses: number }): FullFlowResult {
  const start = new Date(2025, 0, 15);
  const end = graca ? new Date(2025, graca.meses, 15) : undefined;
  const r = calculate({
    initialAmount: principal,
    startDate: start,
    endDate: start,
    indexType: IndexType.PREFIXADA,
    dayCountBasis: DayCountBasis.DC365,
    thesisType: ThesisType.FLUXO_COMPLETO,
    amortizationSystem: AmortizationSystem[sistema],
    remunerationRate: taxaAa,
    numberOfPeriods: n,
    gracePeriod: graca && end ? { type: graca.tipo, endDate: end } : undefined,
  });
  // serializa como a API (Date → string)
  return JSON.parse(JSON.stringify(r.fullFlowResult)) as FullFlowResult;
}

const D = (x: number) => new Decimal(x);
const soma = (v: number[]) => v.reduce((s, x) => s.plus(D(x)), D(0));
const ctv = (x: number) => D(x).mul(100).toDecimalPlaces(0).toNumber();

/** Equivalente anual de 1% a.m. */
const AA_1AM = (Math.pow(1.01, 12) - 1) * 100;

function invariantes(ff: FullFlowResult) {
  const c = montarCronograma(ff);
  const L = c.linhas;
  // saldo final 0,00 e encadeamento do saldo (em centavos exatos)
  expect(L[L.length - 1].saldoFinal).toBe(0);
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    const cap = D(ff.rows[i].closingBalance).minus(ff.rows[i].openingBalance).plus(ff.rows[i].amortization).toDecimalPlaces(2).toNumber();
    if (i < L.length - 1) {
      expect(D(l.saldoInicial).plus(cap).minus(l.amortizacao).toDecimalPlaces(2).toNumber()).toBe(l.saldoFinal);
      expect(L[i + 1].saldoInicial).toBe(l.saldoFinal);
    }
  }
  // totais = somas das linhas exibidas
  expect(soma(L.map(l => l.parcela)).toNumber()).toBe(c.totalPago);
  expect(soma(L.map(l => l.juros)).toNumber()).toBe(c.totalJuros);
  expect(soma(L.map(l => l.amortizacao)).toNumber()).toBe(c.totalAmortizado);
  // juros totais = juros do motor arredondados
  expect(ctv(c.totalJuros)).toBe(ctv(ff.totalInterest));
  return c;
}

describe('cronograma exibido (arredondamento de parcelas)', () => {
  it('Price 100.000, 1% a.m., 360: a soma exibida = total exibido (e explica a diferença de R$ 0,93)', () => {
    const ff = motor('PRICE', 100000, AA_1AM, 360);
    const c = invariantes(ff);
    // motor: total pago = R$ 370.300,53
    expect(c.totalPagoMotor).toBe(370300.53);
    // soma ingênua das parcelas arredondadas uma a uma = 370.299,60 (a diferença de R$ 0,93)
    const ingenua = ff.rows.reduce((s, r) => s.plus(D(r.totalPayment).toDecimalPlaces(2)), D(0)).toNumber();
    expect(ingenua).toBe(370299.6);
    expect(D(c.totalPagoMotor).minus(ingenua).toNumber()).toBe(0.93);
    // regra nova: última parcela absorve os centavos → soma exibida = total exibido = total do motor
    expect(c.totalPago).toBe(370300.53);
    expect(c.diferencaVsMotorCentavos).toBe(0);
    expect(c.linhas[0].parcela).toBe(1028.61);
    expect(c.linhas[358].parcela).toBe(1028.61);
    expect(c.ultimaParcela).toBe(1029.54);
    expect(c.totalAmortizado).toBe(100000);
    expect(c.totalJuros).toBe(270300.53);
  });

  it('Price 12 meses: parcela fixa e fechamento', () => {
    const c = invariantes(motor('PRICE', 100000, AA_1AM, 12));
    expect(c.linhas[0].parcela).toBe(8884.88);
    expect(c.totalAmortizado).toBe(100000);
  });

  it('SAC 360: amortização constante, última linha zera, totais batem', () => {
    const ff = motor('SAC', 100000, AA_1AM, 360);
    const c = invariantes(ff);
    expect(c.totalJuros).toBe(180500);
    expect(c.totalPago).toBe(280500);
    expect(c.linhas[0].parcela).toBe(1277.78);
  });

  it('Bullet: juros periódicos e principal no fim', () => {
    const c = invariantes(motor('BULLET', 50000, 12, 24));
    expect(c.linhas[23].amortizacao).toBe(50000);
    expect(c.linhas[0].amortizacao).toBe(0);
  });

  it('taxa zero: Price/SAC/Bullet sem juros, principal que não divide em centavos', () => {
    for (const s of ['PRICE', 'SAC', 'BULLET'] as const) {
      const c = invariantes(motor(s, 100000, 0, 7)); // 100000/7 = 14285,714…
      expect(c.totalJuros).toBe(0);
      expect(c.totalPago).toBe(100000);
      expect(c.linhas.every(l => l.juros === 0)).toBe(true);
    }
  });

  it('com carência A e B e C: identidades preservadas', () => {
    for (const tipo of [GracePeriodType.A, GracePeriodType.B, GracePeriodType.C]) {
      for (const s of ['PRICE', 'SAC'] as const) {
        const c = invariantes(motor(s, 80000, AA_1AM, 24, { tipo, meses: 6 }));
        expect(c.linhas[0].carencia).toBe(true);
      }
    }
  });

  it('propriedade: para qualquer principal/taxa/prazo/sistema o cronograma fecha', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('PRICE', 'SAC', 'BULLET') as fc.Arbitrary<'PRICE' | 'SAC' | 'BULLET'>,
        fc.integer({ min: 100_00, max: 5_000_000_00 }),
        fc.double({ min: 0, max: 60, noNaN: true }),
        fc.integer({ min: 1, max: 360 }),
        (s, centavos, taxa, n) => {
          const ff = motor(s, centavos / 100, taxa, n);
          const c = invariantes(ff);
          expect(c.totalAmortizado).toBe(centavos / 100);
          // diferença para o motor: só centavos de arredondamento (≤ 1 centavo por linha, na prática ≤ 1)
          expect(Math.abs(c.diferencaVsMotorCentavos)).toBeLessThanOrEqual(1);
        },
      ),
      { numRuns: 150, seed: 2026 },
    );
  });
});
