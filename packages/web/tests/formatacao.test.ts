import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { fmtNum, fmtInt, fmtBRL, fmtPct, fmtTaxa, fmtTaxaNum, fmtFator, fmtAnos, fmtQtd } from '@/lib/formatacao';
import { formatCurrency, formatPercent, formatFactor } from '@/lib/utils';

const nbsp = (s: string) => s.replace(/\u00a0/g, ' ');

describe('formatação pt-BR central', () => {
  it('fmtNum / fmtInt', () => {
    expect(fmtNum(1234.5)).toBe('1.234,50');
    expect(fmtNum(1234567.891, 3)).toBe('1.234.567,891');
    expect(fmtInt(1234567)).toBe('1.234.567');
  });
  it('fmtBRL', () => {
    expect(nbsp(fmtBRL(1234567.89))).toBe('R$ 1.234.567,89');
    expect(nbsp(fmtBRL(-0.004))).toBe('R$ 0,00'); // sem "-0,00"
    expect(nbsp(formatCurrency(100000))).toBe('R$ 100.000,00');
  });
  it('fmtPct: casas fixas, sinal opcional', () => {
    expect(fmtPct(12.5)).toBe('12,50%');
    expect(fmtPct(100)).toBe('100,00%');
    expect(fmtPct(-10.714285)).toBe('-10,71%');
    expect(fmtPct(0.4, 4, { sinal: true })).toBe('+0,4000%');
    expect(fmtPct(0, 2, { sinal: true })).toBe('0,00%');
    expect(formatPercent(1.5, 2)).toBe('1,50%');
  });
  it('fmtTaxa: no máximo 4 casas', () => {
    expect(fmtTaxa(12.682503013196978)).toBe('12,6825%');
    expect(fmtTaxaNum(12.682503013196978)).toBe('12,6825');
    expect(fmtTaxa(10)).toBe('10,00%');
    expect(fmtTaxa(1.0000000000000007)).toBe('1,00%');
    expect(fmtTaxaNum(0.95, 2)).toBe('0,95');
  });
  it('fmtFator', () => {
    expect(fmtFator(0.892857142857)).toBe('0,892857');
    expect(formatFactor(1.135)).toBe('1,135000');
  });
  it('fmtAnos: unidade correta', () => {
    expect(fmtAnos(1)).toBe('1,00 ano');
    expect(fmtAnos(0.5)).toBe('0,50 ano');
    expect(fmtAnos(1.999)).toBe('2,00 anos');
    expect(fmtAnos(2.5)).toBe('2,50 anos');
    expect(fmtAnos(0.996)).toBe('1,00 ano');
  });
  it('fmtQtd', () => {
    expect(fmtQtd(1, 'parcela')).toBe('1 parcela');
    expect(fmtQtd(360, 'parcela')).toBe('360 parcelas');
    expect(fmtQtd(1, 'fluxo')).toBe('1 fluxo');
  });
  it('ausente/NaN/Infinity → "—"', () => {
    for (const f of [fmtNum, fmtInt, fmtBRL, fmtPct, fmtTaxa, fmtFator, fmtAnos]) {
      expect(f(undefined)).toBe('—');
      expect(f(null)).toBe('—');
      expect(f(NaN)).toBe('—');
      expect(f(Infinity)).toBe('—');
    }
  });
  it('propriedade: nenhuma saída tem "." decimal nem "NaN"; taxa ≤ 4 casas', () => {
    fc.assert(
      fc.property(fc.double({ min: -1e9, max: 1e9, noNaN: true }), (n) => {
        for (const t of [fmtNum(n, 4), fmtBRL(n), fmtPct(n), fmtTaxa(n), fmtFator(n), fmtAnos(n)]) {
          // "." só pode ser milhar: sempre seguido de exatamente 3 dígitos
          expect(/\.(?!\d{3}(?:\D|$))/.test(t)).toBe(false);
          expect(t).not.toMatch(/NaN|undefined|e\+|e-/);
        }
        const casas = (fmtTaxaNum(n).split(',')[1] ?? '').length;
        expect(casas).toBeLessThanOrEqual(4);
      }),
      { numRuns: 500, seed: 42 },
    );
  });
});
