import { describe, it, expect } from 'vitest';
import { comoConferirNoBacen, descreverIndice, textoCopiar } from '../src/lib/entradaResumo';
import { SNAPSHOT_PADRAO, type FormSnapshot } from '../src/lib/snapshot';
import type { CalculationResult } from '../src/lib/api';

const s = (p: Partial<FormSnapshot>): FormSnapshot => ({ ...SNAPSHOT_PADRAO, amortRows: [], amount: 100000, startDate: '2025-01-02', endDate: '2026-01-02', ...p });
const r = (indexType: string, p: Partial<CalculationResult> = {}) => ({
  indexType, initialAmount: 100000, finalAmount: 114324.227, accumulatedFactor: 1.14324227, variationPercent: 14.324227,
  startDate: '2025-01-02T12:00:00', endDate: '2026-01-02T12:00:00', currency: 'BRL', hasProjections: false, ...p,
}) as unknown as CalculationResult;

describe('resultado: o que corrigiu o valor', () => {
  it('percentual, spread e pré-fixada', () => {
    expect(descreverIndice(r('CDI'), s({}))).toBe('CDI');
    expect(descreverIndice(r('CDI'), s({ spreadMode: 'percentage', spreadValue: 110 }))).toBe('110,00% do CDI');
    expect(descreverIndice(r('IPCA'), s({ indexType: 'IPCA', spreadMode: 'additive', spreadValue: 6 }))).toBe('IPCA + 6,00% a.a.');
    expect(descreverIndice(r('PREFIXADA'), s({ indexType: 'PREFIXADA', prefixedRate: 12.5 }))).toBe('12,50% a.a.');
  });
  it('texto copiado traz valor, período, índice, fator e variação', () => {
    expect(textoCopiar(r('CDI'), s({})).replace(/\u00a0/g, ' ').split('\n')).toEqual([
      'Valor corrigido: R$ 114.324,23', 'Valor original: R$ 100.000,00', 'Período: 02/01/2025 a 02/01/2026',
      'Índice: CDI', 'Fator: 1,14324227', 'Variação: +14,3242%',
    ]);
  });
});

describe('selo do Bacen só onde a Calculadora do Cidadão faz a mesma conta', () => {
  it('CDI por data; IPCA e IGP-M em mês cheio, com o mês final que se digita lá', () => {
    expect(comoConferirNoBacen(r('CDI'), s({}))).toContain('de 02/01/2025 a 02/01/2026, 100% do CDI');
    expect(comoConferirNoBacen(r('IPCA'), s({ indexType: 'IPCA', startDate: '2024-12-01', endDate: '2025-12-01' }))).toContain('de 12/2024 a 11/2025');
    expect(comoConferirNoBacen(r('IGPM'), s({ indexType: 'IGPM', startDate: '2023-09-01', endDate: '2024-10-01' }))).toContain('de 09/2023 a 09/2024');
    expect(comoConferirNoBacen(r('IGPM'), s({ indexType: 'IGPM', startDate: '2023-09-01', endDate: '2025-01-01' }))).toContain('a 12/2024');
  });
  it('Price mensal com taxa ao mês', () => {
    const f = s({ thesis: 'FLUXO_COMPLETO', amortizationSystem: 'PRICE', numberOfPeriods: 48, remunerationRate: 1, remunerationRateMode: 'am' });
    expect(comoConferirNoBacen(r('CDI'), f)).toContain('48 meses, 1,00% ao mês');
    expect(comoConferirNoBacen(r('CDI'), { ...f, remunerationRateMode: 'aa' })).toBeNull();
    expect(comoConferirNoBacen(r('CDI'), { ...f, amortizationSystem: 'SAC' })).toBeNull();
  });
  it('nada de selo com spread, premissa futura, mês quebrado, amortização, Selic Meta ou INCC', () => {
    expect(comoConferirNoBacen(r('CDI'), s({ spreadMode: 'percentage', spreadValue: 110 }))).toBeNull();
    expect(comoConferirNoBacen(r('CDI', { hasProjections: true }), s({}))).toBeNull();
    expect(comoConferirNoBacen(r('IPCA'), s({ indexType: 'IPCA' }))).toBeNull();
    expect(comoConferirNoBacen(r('CDI'), s({ amortRows: [{ date: '2025-06-01', amount: '100', unit: 'R$' }] }))).toBeNull();
    expect(comoConferirNoBacen(r('SELIC_META'), s({}))).toBeNull();
    expect(comoConferirNoBacen(r('INCC'), s({ indexType: 'INCC', startDate: '2025-01-01', endDate: '2025-06-01' }))).toBeNull();
    expect(comoConferirNoBacen(r('CDI'))).toBeNull();
  });
});
