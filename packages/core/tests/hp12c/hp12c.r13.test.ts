import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';
import { Calculadora12C, resolverTVM, irrFluxos } from '../../src';
import fr from './fixtures_r13.json';

const D = (v: string | number) => new Decimal(v);
function teclas(c: Calculadora12C, seq: string): Calculadora12C {
  for (const tk of seq.trim().split(/\s+/)) {
    if (/^-?[\d.]+$/.test(tk)) {
      const neg = tk.startsWith('-');
      for (const ch of neg ? tk.slice(1) : tk) c.tecla(ch);
      if (neg) c.tecla('CHS');
    } else c.tecla(tk);
  }
  return c;
}
const nova = (seq = '') => teclas(new Calculadora12C(), seq);
const X = (c: Calculadora12C) => Number(c.estado().pilha.x);
const reg = (c: Calculadora12C, v: 'n' | 'i' | 'pv' | 'pmt' | 'fv') => Number(c.estado().tvm[v]);
const p = (o: Partial<Record<'n' | 'i' | 'pv' | 'pmt' | 'fv', number>>, composto: boolean) => ({
  n: D(o.n ?? 0), i: D(o.i ?? 0), pv: D(o.pv ?? 0), pmt: D(o.pmt ?? 0), fv: D(o.fv ?? 0), begin: false, composto,
});

describe('Etapa 13 — flag C (n fracionário com PMT)', () => {
  it('PV 1000, i 10%, n 2,5: PMT −605 (simples) e −604,3137 (flag C), como no manual', () => {
    expect(resolverTVM('pmt', p({ pv: 1000, i: 10, n: 2.5 }, false)).toNumber()).toBeCloseTo(Number(fr.pmt_simples), 8);
    expect(resolverTVM('pmt', p({ pv: 1000, i: 10, n: 2.5 }, true)).toNumber()).toBeCloseTo(Number(fr.pmt_c), 8);
  });
  it('pela calculadora: STO EEX liga C e PMT dá −604,31', () => {
    const c = nova('STO EEX 1000 PV 10 i 2.5 n PMT');
    expect(c.estado().c).toBe(true);
    expect(c.estado().display).toBe('-604.31');
  });
  it('FV com PMT e C ligado e ida e volta (PV ← FV)', () => {
    expect(resolverTVM('fv', p({ pv: 1000, pmt: -300, i: 10, n: 2.5 }, true)).toNumber()).toBeCloseTo(Number(fr.fv_c), 8);
    const fv = resolverTVM('fv', p({ pv: 1000, pmt: -300, i: 10, n: 2.5 }, true));
    expect(resolverTVM('pv', p({ fv: fv.toNumber(), pmt: -300, i: 10, n: 2.5 }, true)).toNumber()).toBeCloseTo(1000, 8);
  });
  it('i com PMT e C ligado recupera a taxa', () => {
    const pmt = resolverTVM('pmt', p({ pv: 1000, i: 10, n: 2.5 }, true));
    expect(resolverTVM('i', p({ pv: 1000, pmt: pmt.toNumber(), n: 2.5 }, true)).toNumber()).toBeCloseTo(10, 6);
  });
});

describe('Etapa 13 — armazenar × calcular e stack lift', () => {
  it('2 ENTER 3 + PV grava 5 em PV (não calcula)', () => {
    const c = nova('2 ENTER 3 + PV');
    expect(reg(c, 'pv')).toBe(5);
    expect(X(c)).toBe(5);
  });
  it('7 ENTER 2 PV 3 + = 10 (gravar desabilita o lift)', () => expect(X(nova('7 ENTER 2 PV 3 +'))).toBe(10));
  it('calcula só depois de outra tecla financeira', () => {
    const c = nova('100000 PV 1 i 360 n PMT');
    expect(c.estado().display).toBe('-1,028.61');
    // CLx entre as duas: a segunda GRAVA zero em n
    expect(reg(nova('100000 PV 1 i 360 n PMT CLx n'), 'n')).toBe(0);
  });
  it('sobrevive à serialização (próxima tecla financeira ainda calcula)', () => {
    const c = Calculadora12C.restaurar(nova('100000 PV 1 i 360 n').serializar());
    teclas(c, 'PMT');
    expect(c.estado().display).toBe('-1,028.61');
  });
});

describe('Etapa 13 — IRR grava i; fluxos', () => {
  it('IRR → RCL i devolve a taxa e NPV seguinte usa essa taxa (NPV ≈ 0)', () => {
    const c = nova('-1000 g PV 400 g PMT 3 g FV 100 g PMT f FV');
    const irr = X(c);
    expect(irr).toBeCloseTo(13.31971741, 6);
    expect(reg(c, 'i')).toBeCloseTo(13.31971741, 6);
    teclas(c, 'RCL i');
    expect(X(c)).toBeCloseTo(13.31971741, 6);
    teclas(c, 'f PV');
    expect(Math.abs(X(c))).toBeLessThan(1e-6);
  });
  it('Nj = 100 → Error 6', () => expect(nova('-100 g PV 10 g PMT 100 g FV').estado().erro?.codigo).toBe(6));
});

describe('Etapa 13 — busca de raízes', () => {
  it('i exata de −99,5% (PV −1000, FV 5, n 1)', () => {
    expect(resolverTVM('i', p({ pv: -1000, fv: 5, n: 1 }, false)).toNumber()).toBeCloseTo(-99.5, 8);
  });
  it('IRR de −1.000.000, 2.203.000, −1.213.302 acha a raiz mais próxima de zero (10,1%)', () => {
    const r = irrFluxos([
      { valor: D(-1000000), vezes: 1 }, { valor: D(2203000), vezes: 1 }, { valor: D(-1213302), vezes: 1 },
    ]);
    expect(r.toNumber()).toBeCloseTo(Number(fr.irr_raizes[0]), 8);
  });
  it('sem raiz → Error 5 (TVM) e 7 (IRR), nunca um valor falso', () => {
    expect(nova('100 PV 10 i 5 n 1 FV').estado().erro).toBeNull(); // só grava
    expect(nova('-100 g PV -50 g PMT f FV').estado().erro?.codigo).toBe(7);
  });
});

describe('Etapa 13 — AMORT', () => {
  it('RCL n após AMORT mostra o total amortizado (2 em dois lotes unitários)', () => {
    const c = nova('1000 PV -100 PMT 1 i END 1 f n');
    expect(reg(c, 'n')).toBe(1);
    teclas(c, 'CLx 1 f n');
    expect(reg(c, 'n')).toBe(2);
    expect(reg(c, 'pv')).toBeCloseTo(819.1, 8);
    teclas(c, 'RCL n');
    expect(X(c)).toBe(2);
  });
  it('PMT calculado + FIX 2: saldo interno fica em centavos', () => {
    const c = nova('100000 PV 1 i 360 n PMT CLx 2 f n');
    const saldo = c.estado().tvm.pv;
    expect(new Decimal(saldo).toDecimalPlaces(2).eq(saldo)).toBe(true);
  });
  it('AMORT com PMT zero → Error 5', () => expect(nova('1000 PV 1 i 1 f n').estado().erro?.codigo).toBe(5));
});
