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

/** Invariantes de não negatividade e identidade por linha (itens 1 e 5 da revisão) */
function naoNegativo(ff: FullFlowResult) {
  const c = montarCronograma(ff);
  for (const l of c.linhas) {
    expect(l.parcela).toBeGreaterThanOrEqual(0);
    expect(l.amortizacao).toBeGreaterThanOrEqual(0);
    expect(l.saldoFinal).toBeGreaterThanOrEqual(0);
    expect(l.saldoInicial).toBeGreaterThanOrEqual(0);
    expect(l.juros).toBeGreaterThanOrEqual(0);
    // identidade da linha
    const id = D(l.juros).minus(l.capitalizado).minus(l.diferido).plus(l.diferidoPago).plus(l.amortizacao);
    expect(id.toDecimalPlaces(2).toNumber()).toBe(l.parcela);
  }
  expect(c.linhas[c.linhas.length - 1].saldoFinal).toBe(0);
  // Σ amortização = principal + capitalizados; Σ diferidos pagos = Σ diferidos
  expect(D(c.totalAmortizado).minus(c.principal).minus(c.totalCapitalizado).abs().toNumber()).toBeLessThan(0.0001);
  expect(soma(c.linhas.map(l => l.diferidoPago)).toNumber()).toBe(c.totalDiferido);
  // total exibido = total do motor (±1 centavo)
  expect(Math.abs(c.diferencaVsMotorCentavos)).toBeLessThanOrEqual(1);
  expect(soma(c.linhas.map(l => l.parcela)).toNumber()).toBe(c.totalPago);
  return c;
}

describe('cronograma: nunca negativo, centavos distribuídos', () => {
  it('Price R$ 100, taxa zero, 600 parcelas (caso da revisão)', () => {
    const c = naoNegativo(motor('PRICE', 100, 0, 600));
    expect(c.totalPago).toBe(100);
    expect(c.centavosDistribuidos).toBe(true);
    expect(c.linhas.every(l => l.parcela <= 0.17)).toBe(true);
  });

  it('baixa razão principal/prazo, todos os sistemas, com e sem juros', () => {
    for (const s of ['PRICE', 'SAC', 'BULLET'] as const) {
      for (const [p, taxa, n] of [[100, 0, 600], [1000, 0, 600], [50, 12, 600], [0.5, 0, 7], [1, 30, 599], [999.99, 0.5, 600]] as const) {
        const c = naoNegativo(motor(s, p, taxa, n));
        expect(c.totalAmortizado).toBe(p);
      }
    }
  });

  it('Price com principal comum continua com parcela fixa (sem distribuição)', () => {
    const c = naoNegativo(motor('PRICE', 100000, AA_1AM, 360));
    expect(c.centavosDistribuidos).toBe(false);
  });

  it('carência A–D: total do cronograma = total do motor (±1 centavo) e composição explícita', () => {
    for (const tipo of [GracePeriodType.A, GracePeriodType.B, GracePeriodType.C, GracePeriodType.D]) {
      for (const s of ['PRICE', 'SAC', 'BULLET'] as const) {
        const c = naoNegativo(motor(s, 80000, AA_1AM, 24, { tipo, meses: 6 }));
        if (tipo === GracePeriodType.A || tipo === GracePeriodType.D) {
          expect(c.totalCapitalizado).toBeGreaterThan(0);
          expect(c.totalDiferido).toBe(0);
        } else if (tipo === GracePeriodType.B) {
          expect(c.totalDiferido).toBeGreaterThan(0);
          expect(c.totalCapitalizado).toBe(0);
        } else {
          expect(c.totalDiferido + c.totalCapitalizado).toBe(0);
        }
      }
    }
  });

  it('Price R$ 80 mil, 24 meses, 1% a.m., carência A de 6: amortização = principal + capitalizado', () => {
    const c = naoNegativo(motor('PRICE', 80000, AA_1AM, 24, { tipo: GracePeriodType.A, meses: 6 }));
    expect(c.totalAmortizado).toBeGreaterThan(80000);
    expect(c.totalAmortizado).toBe(D(80000).plus(c.totalCapitalizado).toNumber());
  });

  it('Price R$ 476,37 a 1% a.a., 24 parcelas, carência B de 22: soma = motor (era 0,11 de diferença)', () => {
    const c = naoNegativo(motor('PRICE', 476.37, 1, 24, { tipo: GracePeriodType.B, meses: 22 }));
    expect(Math.abs(c.diferencaVsMotorCentavos)).toBeLessThanOrEqual(1);
  });

  it('propriedade: prazos até 600, com carência, nunca negativo e fecha', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('PRICE', 'SAC', 'BULLET') as fc.Arbitrary<'PRICE' | 'SAC' | 'BULLET'>,
        fc.integer({ min: 1_00, max: 2_000_000_00 }),
        fc.double({ min: 0, max: 40, noNaN: true }),
        fc.integer({ min: 2, max: 600 }),
        fc.option(fc.record({ tipo: fc.constantFrom(GracePeriodType.A, GracePeriodType.B, GracePeriodType.C, GracePeriodType.D), frac: fc.double({ min: 0, max: 0.9, noNaN: true }) }), { nil: undefined }),
        (s, centavos, taxa, n, g) => {
          const meses = g ? Math.min(Math.floor(g.frac * n), n - 1, 24) : 0;
          const ff = motor(s, centavos / 100, taxa, n, g && meses > 0 ? { tipo: g.tipo, meses } : undefined);
          naoNegativo(ff);
        },
      ),
      { numRuns: 120, seed: 2027 },
    );
  });
});

