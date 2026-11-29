import { describe, it, expect, afterEach } from 'vitest';
import { calcularSemIndice } from '../src/services/CalculoPayload';

const base = {
  thesisType: 'FLUXO_COMPLETO', initialAmount: 100000, startDate: '2025-01-01', endDate: '2025-01-01',
  indexType: 'PREFIXADA', dayCountBasis: 365, remunerationRate: 12, numberOfPeriods: 12, amortizationSystem: 'PRICE',
};

describe('limites de trabalho (item 7)', () => {
  it('600 parcelas passa; 601, fracionário e não finito são 400 em pt-BR', () => {
    expect(calcularSemIndice({ ...base, numberOfPeriods: 600 })?.status).toBe(200);
    for (const n of [601, 1e9, 12.5, 0]) {
      const r = calcularSemIndice({ ...base, numberOfPeriods: n })!;
      expect(r.status).toBe(400);
      expect(String(r.body.error)).toMatch(/parcelas|inteiro|pelo menos/);
    }
    expect(calcularSemIndice({ ...base, numberOfPeriods: Infinity })!.status).toBe(400);
  });

  it('fluxos, eventos periódicos e datas fora do intervalo', () => {
    const fluxos = Array.from({ length: 2001 }, (_, i) => ({ date: '2025-01-01', amount: i % 2 ? 1 : -1 }));
    const vp = { thesisType: 'VALOR_PRESENTE', startDate: '2025-01-01', referenceDate: '2025-01-01', discountRate: 10, cashFlows: fluxos };
    const r = calcularSemIndice(vp)!;
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/Limite de 2000/);
    const per = { ...base, amortizations: [{ date: '2025-01-01', type: 'PERIODIC', value: 1, periodicity: 'MONTHLY', periodicEndDate: '2200-12-31' }] };
    expect(calcularSemIndice(per)!.status).toBe(400);
    const r2 = calcularSemIndice({ ...base, startDate: '0001-01-01' })!;
    expect(r2.status).toBe(400);
    expect(r2.body.error).toMatch(/1900/);
    expect(calcularSemIndice({ ...base, startDate: '2025-02-30' })!.status).toBe(400);
  });
});

describe('datas civis independentes de fuso (item 3)', () => {
  const tz0 = process.env.TZ;
  afterEach(() => { if (tz0 === undefined) delete process.env.TZ; else process.env.TZ = tz0; });
  const casos = [
    base,
    { ...base, amortizationSystem: 'SAC', startDate: '2025-01-31', installmentPeriodicity: 'MONTHLY' },
    { thesisType: 'VALOR_PRESENTE', startDate: '2025-01-01', referenceDate: '2025-01-01', discountRate: 10,
      cashFlows: [{ date: '2025-03-01', amount: 100 }, { date: '2026-03-01', amount: 100 }] },
  ];

  it('mesma saída JSON em UTC, São Paulo, Tóquio e Auckland; 1ª parcela = 01/02 civil', () => {
    for (const c of casos) {
      const saidas: string[] = [];
      for (const tz of ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo', 'Pacific/Auckland', 'Pacific/Honolulu']) {
        process.env.TZ = tz;
        const r = calcularSemIndice(c)!;
        expect(r.status).toBe(200);
        saidas.push(JSON.stringify(r.body));
      }
      expect(new Set(saidas).size).toBe(1);
    }
    process.env.TZ = 'Asia/Tokyo';
    const r = calcularSemIndice(base)!;
    expect(r.body.fullFlowResult.rows[0].date).toBe('2025-02-01T12:00:00.000Z');
    expect(r.body.startDate.slice(0, 10)).toBe('2025-01-01');
  });
});
