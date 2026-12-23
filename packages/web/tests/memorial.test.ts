import { describe, it, expect } from 'vitest';
import { calculate } from '@correcao/core';
import { formulaDe, type EntradasFormula } from '../src/lib/memorial';
import { SNAPSHOT_PADRAO } from '../src/lib/snapshot';

/**
 * O texto do memorial precisa levar ao número da memória. Avalia a fórmula impressa com os dados da 1ª linha
 * e compara com o fator que o motor calculou.
 */
const D = (s: string) => new Date(`${s}T00:00:00`);
const num = (t: string) => Number(t.replace(/\./g, '').replace(',', '.')) / 100;
/** Troca "110,00%" por fração e as variáveis pelos valores; ^ vira **. */
function avaliar(expr: string, vars: Record<string, number>): number {
  let e = expr.replace(/([\d.]+,\d+)%/g, (_, n) => String(num(n)));
  for (const [k, v] of Object.entries(vars)) e = e.split(k).join(String(v));
  e = e.replace(/−/g, '-').replace(/×/g, '*').replace(/\^/g, '**').replace(/\[/g, '(').replace(/\]/g, ')');
  return new Function(`return ${e}`)() as number;
}
const com = (p: Partial<EntradasFormula>) => ({ ...SNAPSHOT_PADRAO, ...p });
const base = { initialAmount: 1000, thesisType: 'CORRECAO_SIMPLES', currency: 'BRL' };
const spreads: [string, Partial<EntradasFormula>, any][] = [
  ['sem spread', {}, undefined],
  ['110% do índice', { spreadMode: 'percentage', spreadValue: 110 }, { mode: 'percentage', value: 110 }],
  ['índice + 2,5% a.a.', { spreadMode: 'additive', spreadValue: 2.5 }, { mode: 'additive', value: 2.5 }],
];

describe('fórmula impressa = fator da memória', () => {
  for (const [nome, entradas, spread] of spreads) {
    it(`CDI ${nome}`, () => {
      const r = calculate({ ...base, indexType: 'CDI', dayCountBasis: 252, startDate: D('2025-01-02'), endDate: D('2025-01-03'),
        spread: spread && { ...spread, ...(spread.mode === 'additive' && { additiveBase: 252 }) }, indexData: [{ date: D('2025-01-02'), value: 12.15 }] } as any);
      const f = formulaDe(r as any, com(entradas)).split('fator_dia = ')[1].split('; fator')[0];
      expect(avaliar(f, { 'taxa_a.a.': 12.15 })).toBeCloseTo(r.memoryRows[0].dailyFactor, 12);
    });
    it(`IPCA ${nome}`, () => {
      const r = calculate({ ...base, indexType: 'IPCA', dayCountBasis: 365, startDate: D('2025-01-10'), endDate: D('2025-01-31'), spread, indexData: [{ date: D('2025-01-01'), value: 0.16 }] } as any);
      const f = formulaDe(r as any, com(entradas)).replace('fator = Π ', '');
      expect(avaliar(f, { 'índice_mês': 0.16, dias_usados: 21, 'dias_do_mês': 31, dc: 21 })).toBeCloseTo(r.memoryRows[0].dailyFactor, 12);
    });
    it(`SOFR ${nome}`, () => {
      const r = calculate({ ...base, indexType: 'SOFR', dayCountBasis: 360, startDate: D('2025-01-02'), endDate: D('2025-01-03'), spread, indexData: [{ date: D('2025-01-02'), value: 4.4 }] } as any);
      const f = formulaDe(r as any, com(entradas)).replace('fator = Π ', '').split(', n =')[0];
      expect(avaliar(f, { SOFR: 4.4, 'n/360': 1 / 360 })).toBeCloseTo(r.memoryRows[0].dailyFactor, 12);
    });
  }

  it('correção com juros mostra os juros, simples ou compostos', () => {
    const r = { thesisType: 'CORRECAO_COM_JUROS', indexType: 'IPCA', dayCountBasis: 365 } as any;
    expect(formulaDe(r, com({ interestRate: 6, interestType: 'COMPOSTA' }))).toContain('× (1 + 6,00%)^(dc/365)');
    expect(formulaDe(r, com({ interestRate: 6, interestType: 'SIMPLES' }))).toContain('+ principal × 6,00% × dc/365');
  });

  it('carência B e C dizem que o saldo fica parado', () => {
    const r = { thesisType: 'CORRECAO_COM_CARENCIA', indexType: 'CDI', dayCountBasis: 252 } as any;
    expect(formulaDe(r, com({ gracePeriodType: 'B', gracePeriodEndDate: '2025-06-30' }))).toContain('parado até 30/06/2025');
    expect(formulaDe(r, com({ gracePeriodType: 'A', gracePeriodEndDate: '2025-06-30' }))).not.toContain('parado');
  });
});
