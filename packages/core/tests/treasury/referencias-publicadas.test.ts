/**
 * Tesouraria contra valores publicados por fora do projeto.
 *   B3: Manual de Apreçamento, Futuros, eq. 2.1 (dólar futuro)
 *   Tesouro dos EUA: 31 CFR 356, Apêndice B, seção VI.D (exemplos numéricos)
 *   Tesouro Nacional: Metodologia de Cálculo dos Títulos Públicos (exemplos de 21/05/2008)
 */

import { describe, it, expect } from 'vitest';
import { crossCcyToCdi, duration, forwardUsdBrl, puLtn, puNtnf, tbillYields } from '../../src';

describe('Dólar a termo: cupom cambial linear em dc/360 (B3)', () => {
  it.each([
    [126, 180, 5.61977964],
    [252, 360, 5.8527712],
    [756, 1080, 6.93085942],
  ])('spot 5,40, pré 14,40%%, cupom 5,55%%, %i du / %i dc', (du, dc, esperado) => {
    const r = forwardUsdBrl({ spot: 5.4, iBrAa: 0.144, du, cupomUsdAa: 0.0555, dc });
    expect(r.forward).toBeCloseTo(esperado, 7);
  });

  it('implica o mesmo câmbio a termo da dívida em dólar (cross-currency)', () => {
    const f = forwardUsdBrl({ spot: 1, iBrAa: 0.144, du: 756, cupomUsdAa: 0.0555, dc: 1080 });
    const x = crossCcyToCdi({ cdiAa: 0.144, cupomEstrangeiroAa: 0.0555, spreadEstrangeiroAa: 0, du: 756, dc: 1080 });
    expect(Math.pow(f.forward, 252 / 756) - 1).toBeCloseTo(x.cambioFwdAa, 10);
  });
});

describe('T-bill: bond-equivalent yield do Tesouro dos EUA', () => {
  it('20 dias, preço 99,559444: 8,076%', () => {
    expect(tbillYields({ face: 100, preco: 99.559444, dias: 20 }).bey).toBeCloseTo(0.08076, 5);
  });
  it('364 dias, preço 92,265: 8,237%', () => {
    expect(tbillYields({ face: 100, preco: 92.265, dias: 364 }).bey).toBeCloseTo(0.082373244, 8);
  });
  it('não salta na passagem de meio ano', () => {
    const y = (dias: number) => tbillYields({ face: 100, preco: 97.5, dias }).bey;
    expect(Math.abs(y(182) - y(183))).toBeLessThan(0.0004);
  });
});

describe('Títulos públicos: exemplos do Tesouro Nacional', () => {
  it('LTN 01/07/2010 a 14,36%, 532 du: PU 753,315323', () => {
    expect(puLtn({ vn: 1000, iaa: 0.1436, du: 532 }).pu).toBeCloseTo(753.315323, 6);
  });
  it('NTN-F 01/01/2014 a 13,66%: PU 903,075616', () => {
    const cuponsDu = [28, 159, 281, 409, 532, 660, 784, 911, 1036, 1162, 1285, 1415];
    const r = puNtnf({ face: 1000, iaa: 0.1366, couponRateAnnual: 0.1, m: 2, cuponsDu });
    // O Tesouro arredonda cupom e fluxos; sem arredondar, a diferença fica abaixo de R$ 0,0001.
    expect(Math.abs(r.pu - 903.075616)).toBeLessThan(1e-4);
  });
  it('Duration (exemplo da função DURAÇÃO do Excel): 5,993775 anos', () => {
    const r = duration({ face: 100, couponRateAnnual: 0.08, ytm: 1.045 ** 2 - 1, m: 2, n: 16 });
    expect(r.macaulayDuration).toBeCloseTo(5.993774956, 8);
  });
});
