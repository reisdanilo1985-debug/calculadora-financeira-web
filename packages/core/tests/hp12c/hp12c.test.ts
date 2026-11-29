import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import Decimal from 'decimal.js';
import {
  Calculadora12C, resolverTVM, amortizar, npvFluxos, irrFluxos, ParamsTVM,
  calculate, AmortizationSystem, CalculationInput, DayCountBasis, IndexType, ThesisType,
} from '../../src';
import fx from './fixtures.json';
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
const Y = (c: Calculadora12C) => Number(c.estado().pilha.y);

describe('HP12C — pilha, aritmética e stack lift', () => {
  it('(1+2)×(3+4) = 21', () => expect(X(nova('1 ENTER 2 + 3 ENTER 4 + *'))).toBe(21));
  it('ENTER repetido preenche a pilha (T duplica na queda)', () => {
    const c = nova('3 ENTER ENTER ENTER +');
    expect(X(c)).toBe(6);
    c.tecla('+');
    expect(X(c)).toBe(9);
  });
  it('ENTER desabilita o lift: o próximo número sobrescreve X', () => {
    const c = nova('5 ENTER 6');
    expect([X(c), Y(c)]).toEqual([6, 5]);
  });
  it('CLx desabilita o lift', () => {
    const c = nova('7 ENTER CLx 8');
    expect([X(c), Y(c)]).toEqual([8, 7]);
  });
  it('resultado de operação habilita o lift', () => {
    const c = nova('2 ENTER 3 + 4');
    expect([X(c), Y(c)]).toEqual([4, 5]);
  });
  it('LSTx, x<>y e R↓', () => {
    expect(X(nova('2 ENTER 3 * LSTx'))).toBe(3);
    const c = nova('1 ENTER 2 ENTER 3 ENTER 4 R↓');
    expect(c.estado().pilha).toEqual({ x: '3', y: '2', z: '1', t: '4' });
    expect(X(nova('1 ENTER 2 x<>y'))).toBe(1);
  });
  it('funções unárias e potência', () => {
    expect(X(nova('4 1/x'))).toBe(0.25);
    expect(X(nova('2 ENTER 10 y^x'))).toBe(1024);
    expect(X(nova('144 g y^x'))).toBe(12);
    expect(nova('1 g 1/x').estado().pilha.x).toBe('2.718281828');
    expect(nova('10 g %T').estado().pilha.x).toBe('2.302585093');
    expect(X(nova('-3.75 g %'))).toBe(-3);
    expect(X(nova('-3.75 g Δ%'))).toBe(-0.75);
    expect(X(nova('-5 ABS'))).toBe(5);
  });
  it('arredonda a pilha em 10 dígitos significativos', () => {
    expect(nova('1 ENTER 3 /').estado().pilha.x).toBe('0.3333333333');
    expect(nova('2 g y^x').estado().pilha.x).toBe('1.414213562');
  });
  it('porcentagens', () => {
    const c = nova('200 ENTER 15 %');
    expect([X(c), Y(c)]).toEqual([30, 200]);
    expect(X(nova('80 ENTER 100 Δ%'))).toBe(25);
    expect(X(nova('80 ENTER 20 %T'))).toBe(25);
    expect(X(nova('100 ENTER 80 Δ%'))).toBe(-20);
  });
  it('entrada de dígitos, CHS, EEX e exibição no padrão HP / FIX', () => {
    const c = nova('1234.5');
    expect(c.estado().display).toBe('1,234.5');
    expect(c.estado().entrando).toBe(true);
    c.tecla('CHS');
    expect(X(c)).toBe(-1234.5);
    expect(nova('1 EEX 3').estado().pilha.x).toBe('1000');
    expect(nova('1 EEX 3 CHS').estado().pilha.x).toBe('0.001');
    expect(nova('1234.5678 ENTER').estado().display).toBe('1,234.57');
    expect(nova('f 4 1 ENTER 3 /').estado().display).toBe('0.3333');
    expect(nova('f 0 2.5 ENTER').estado().display).toBe('3');
    expect(nova('12345678901 ENTER').estado().pilha.x).toBe('1234567890'); // limite de 10 dígitos
    expect(nova('100 ENTER').estado().display).toBe('100.00');
    expect(nova('100 ENTER').estado().formatoDecimal).toBe('HP');
    const br = nova('100 ENTER ON .');
    expect(br.estado().formatoDecimal).toBe('BR');
    expect(br.estado().display).toBe('100,00');
    br.tecla('ON'); br.tecla('.');
    expect(br.estado().formatoDecimal).toBe('HP');
    expect(br.estado().display).toBe('100.00');
    const tvmBr = nova('100000 PV 1 i 360 n PMT ON .');
    expect(tvmBr.estado().display).toBe('-1.028,61');
  });
  it('erros de matemática: Error 0, pilha preservada, qualquer tecla limpa', () => {
    const c = nova('1 ENTER 0 /');
    expect(c.estado().display).toBe('Error 0');
    expect(c.estado().erro?.codigo).toBe(0);
    c.tecla('5');
    expect(c.estado().erro).toBeNull();
    expect(Y(c)).toBe(1);
    expect(nova('-4 √x').estado().erro?.codigo).toBe(0);
    expect(nova('0 LN').estado().erro?.codigo).toBe(0);
    expect(nova('0 1/x').estado().erro?.codigo).toBe(0);
    expect(nova('-8 ENTER 0.5 y^x').estado().erro?.codigo).toBe(0);
  });
  it('registradores STO/RCL (0–9, .0–.9, aritmética) e flag C', () => {
    expect(X(nova('42 STO 5 CLx RCL 5'))).toBe(42);
    expect(X(nova('7 STO . 3 CLx RCL . 3'))).toBe(7);
    expect(X(nova('10 STO 1 5 STO + 1 RCL 1'))).toBe(15);
    expect(X(nova('10 STO 1 4 STO / 1 RCL 1'))).toBe(2.5);
    expect(nova('STO EEX').estado().c).toBe(true);
    const c = nova('5 STO 2 f CLx RCL 2');
    expect(X(c)).toBe(0); // f CLx = CLEAR REG
  });
});

describe('HP12C — TVM', () => {
  const perto = (a: number, b: number, d = 6) => expect(Math.abs(a - b)).toBeLessThan(10 ** -d);
  it('financiamento 100000, 1% a.m., 360 → PMT (END e BEG)', () => {
    const c = nova('100000 PV 1 i 360 n PMT');
    perto(X(c), fx.pmt_end);
    expect(c.estado().display).toBe('-1,028.61');
    perto(X(nova('g 7 100000 PV 1 i 360 n PMT')), fx.pmt_beg);
  });
  it('FV e PV em END/BEG', () => {
    perto(X(nova('12 n 2 i -1000 PV -100 PMT FV')), fx.fv_end);
    perto(X(nova('g 7 12 n 2 i -1000 PV -100 PMT FV')), fx.fv_beg);
    perto(X(nova('360 n 1 i -1028.61 PMT PV')), fx.pv_end, 4);
    perto(X(nova('g 7 360 n 1 i -1028.61 PMT PV')), fx.pv_beg, 4);
  });
  it('i a partir de PMT (END/BEG)', () => {
    perto(X(nova('100000 PV -1028.61 PMT 360 n i')), fx.rate_end, 8);
    perto(X(nova('g 8 g 7 100000 PV -1028.61 PMT 360 n i')), fx.rate_beg, 8);
  });
  it('n: arredondado para cima como a 12C; motor dá o contínuo', () => {
    expect(X(nova('10000 PV 1 i -500 PMT n'))).toBe(23);
    expect(X(nova('g 7 10000 PV 1 i -500 PMT n'))).toBe(23);
    const p: ParamsTVM = { n: D(0), i: D(1), pv: D(10000), pmt: D(-500), fv: D(0), begin: false, composto: false };
    perto(resolverTVM('n', p).toNumber(), fx.nper_end, 9);
    perto(resolverTVM('n', { ...p, begin: true }).toNumber(), fx.nper_beg, 9);
    expect(X(nova('100000 PV 1 i 360 n PMT n'))).toBe(360); // n inteiro exato permanece
  });
  it('n fracionário: juros simples na fração (padrão) e compostos com flag C', () => {
    perto(X(nova('1000 PV 2 i 2.5 n FV')), Number(fx.frac_fv_simples), 6);
    perto(X(nova('STO EEX 1000 PV 2 i 2.5 n FV')), Number(fx.frac_fv_composto), 5);
  });
  it('12× e 12÷', () => {
    const c = nova('30 g n 12 g i');
    expect(c.estado().tvm.n).toBe('360');
    expect(c.estado().tvm.i).toBe('1');
    perto(X(nova('30 g n 12 g i 100000 PV PMT')), fx.pmt_end);
  });
  it('Error 5 sem solução', () => {
    expect(nova('100 PV 100 PMT 10 n i').estado().erro?.codigo).toBe(5);
    expect(nova('100 PV 1 i n').estado().erro?.codigo).toBe(5);
    expect(nova('10 n 1 i 100 PV PMT PMT').estado().erro).toBeNull();
  });
  it('reconcilia com o PMT Price do core (FullFlow, 12% a.a., 12 parcelas)', () => {
    const inp: CalculationInput = {
      initialAmount: 100000, startDate: new Date(2025, 0, 15), endDate: new Date(2025, 0, 15),
      indexType: IndexType.PREFIXADA, dayCountBasis: DayCountBasis.DC365, thesisType: ThesisType.FLUXO_COMPLETO,
      amortizationSystem: AmortizationSystem.PRICE, remunerationRate: 12, numberOfPeriods: 12,
    };
    const parcela = calculate(inp).fullFlowResult!.rows[0].totalPayment;
    const im = D(1.12).pow(D(1).div(12)).minus(1).times(100);
    const p = resolverTVM('pmt', { n: D(12), i: im, pv: D(100000), pmt: D(0), fv: D(0), begin: false, composto: false });
    expect(Math.abs(-p.toNumber() - parcela)).toBeLessThan(1e-6);
  });
});

describe('HP12C — fluxo de caixa', () => {
  const perto = (a: number, b: number, d = 8) => expect(Math.abs(a - b)).toBeLessThan(10 ** -d);
  it('IRR e NPV de −1000, 300, 400, 500, 600', () => {
    const base = '-1000 g PV 300 g PMT 400 g PMT 500 g PMT 600 g PMT';
    perto(X(nova(base + ' f FV')), fx.irr_basico);
    perto(X(nova(base + ' 10 i f PV')), fx.npv_10, 6);
  });
  it('com Nj: −1000, 400×2, 700', () => {
    const base = '-1000 g PV 400 g PMT 2 g FV 700 g PMT';
    perto(X(nova(base + ' f FV')), fx.irr_nj);
    perto(X(nova(base + ' 8 i f PV')), fx.npv_nj_8, 6);
    expect(nova(base).estado().fluxos.length).toBe(3);
  });
  it('erros: sem troca de sinal (7), Nj inválido (6, p. 188), CF0 + 20 CFj (p. 63; o 21º → 6)', () => {
    expect(nova('-100 g PV -50 g PMT f FV').estado().erro?.codigo).toBe(7);
    // Auditoria 12C (estágio 3): CFj sem CF0 apenas guarda no próximo registrador (p. 61); Nj fora de 0–99 ou não inteiro → Error 6 (Apêndice C, p. 188)
    expect(nova('5 g PMT').estado().erro).toBeNull();
    expect(nova('-100 g PV 10 g PMT 1.5 g FV').estado().erro?.codigo).toBe(6);
    expect(nova('-100 g PV 10 g PMT 1 CHS g FV').estado().erro?.codigo).toBe(6);
    expect(nova('-100 g PV 10 g PMT 100 g FV').estado().erro?.codigo).toBe(6);
    const c = nova('-100 g PV');
    for (let k = 0; k < 20; k++) teclas(c, '10 g PMT');
    expect(c.estado().erro).toBeNull();
    expect(c.estado().fluxos.length).toBe(21); // CF0 + 20 CFj (CF20 fica no registrador FV)
    teclas(c, '10 g PMT');
    expect(c.estado().erro?.codigo).toBe(6);
  });
  it('Nj equivale a repetir o fluxo (motor)', () => {
    const a = [{ valor: D(-1000), vezes: 1 }, { valor: D(300), vezes: 3 }];
    const b = [{ valor: D(-1000), vezes: 1 }, ...[1, 2, 3].map(() => ({ valor: D(300), vezes: 1 }))];
    expect(npvFluxos(a, D(7)).minus(npvFluxos(b, D(7))).abs().toNumber()).toBeLessThan(1e-30);
    expect(irrFluxos(a).minus(irrFluxos(b)).abs().toNumber()).toBeLessThan(1e-25);
  });
});

describe('HP12C — amortização, datas, depreciação, estatística', () => {
  it('AMORT 12 parcelas (END/BEG) = juros, principal e saldo independentes', () => {
    const prep = '100000 PV 1 i 360 n PMT CLx 12 f n';
    const c = nova(prep);
    expect(c.estado().display).toBe('-11,980.47');
    expect(X(c)).toBe(Number(fx.amort12_end[0]));
    expect(Y(c)).toBeCloseTo(Number(fr.amort_end[1]), 5); // etapa 13: PMT/principal/saldo ao mostrador
    expect(Number(c.estado().tvm.pv)).toBeCloseTo(Number(fr.amort_end[2]), 4);
    const b = nova('g 7 100000 PV 1 i -1028.612597 PMT 12 f n') // etapa 13: BEG sem juros só se n=0;
    expect(X(b)).toBe(Number(fr.amort_beg[0]));
    expect(Y(b)).toBeCloseTo(Number(fr.amort_beg[1]), 5);
  });
  it('AMORT consecutivo (12 + 12) = 24 de uma vez', () => {
    const base = { saldo: D(100000), pmt: D(fx.pmt10), i: D(1), begin: false, casas: 2 };
    const a = amortizar({ ...base, jaAmortizados: 0, quantidade: 12 });
    const b = amortizar({ ...base, saldo: a.saldo, jaAmortizados: 12, quantidade: 12 });
    const t = amortizar({ ...base, jaAmortizados: 0, quantidade: 24 });
    expect(a.juros.plus(b.juros).eq(t.juros)).toBe(true);
    expect(b.saldo.eq(t.saldo)).toBe(true);
  });
  it('ΔDYS (M.DY e D.MY) e DATE', () => {
    const c = nova('4.282004 ENTER 11.292026 g EEX');
    expect([X(c), Y(c)]).toEqual([fx.ddys[0], fx.ddys[1]]);
    const d = nova('g 4 28.042004 ENTER 29.112026 g EEX');
    expect([X(d), Y(d)]).toEqual([fx.ddys[0], fx.ddys[1]]);
    const e = nova('11.292026 ENTER 90 g CHS');
    expect(X(e)).toBe(2.272027);
    expect(e.estado().display).toBe(`02-27-2027 ${fx.date_add[1]}`);
    expect(nova('13.012026 ENTER 1.012026 g EEX').estado().erro?.codigo).toBe(8);
    expect(nova('2.302026 ENTER 1.012026 g EEX').estado().erro?.codigo).toBe(8);
  });
  it('depreciação SL, SOYD, DB', () => {
    const base = '5 n 10000 PV 1000 FV';
    const sl = nova(base + ' 2 f %T');
    expect([X(sl), Y(sl)]).toEqual(fx.dep_sl.map(Number));
    const so = nova(base + ' 2 f Δ%');
    expect([X(so), Y(so)]).toEqual(fx.dep_soyd.map(Number));
    const d = nova(base + ' 200 i 3 f %');
    expect([X(d), Y(d)]).toEqual(fx.dep_db.map(Number));
    expect(nova(base + ' 6 f %T').estado().erro?.codigo).toBe(0);
  });
  it('estatística: Σ+, x̄, s, ŷ,r, x̂,r, x̄w (g 2 / g 1 / g 6 como na 12C)', () => {
    const c = new Calculadora12C();
    fx.est.xs.forEach((x, k) => teclas(c, `${fx.est.ys[k]} ENTER ${x} g +`));
    expect(X(c)).toBe(5);
    teclas(c, 'g 0');
    expect([X(c), Y(c)].map((v) => +v.toFixed(9))).toEqual([3, +fx.est.ym.toFixed(9)]);
    teclas(c, 'g .');
    expect(X(c)).toBeCloseTo(fx.est.sx, 9);
    expect(Y(c)).toBeCloseTo(fx.est.sy, 9);
    teclas(c, '6 g 2'); // Estágio 3: ŷ,r na tecla 2 (x̂,r na 1, x̄w na 6) — manual pp. 83–86, face da 12C
    expect(X(c)).toBeCloseTo(fx.est.yhat6, 8);
    expect(Y(c)).toBeCloseTo(fx.est.r, 8);
    teclas(c, `${fx.est.ym} g 1`); // x̂,r na tecla 1: estimativa de x dado y=ȳ → x̄
    expect(X(c)).toBeCloseTo(fx.est.xm, 8);
    expect(Y(c)).toBeCloseTo(fx.est.r, 8);
    teclas(c, 'g 6'); // x̄w na tecla 6
    const sxy = fx.est.xs.reduce((a, x, k) => a + x * fx.est.ys[k], 0);
    const sx = fx.est.xs.reduce((a, x) => a + x, 0); // x̄w = Σxy/Σx (peso em X; manual p. 85), conforme a auditoria
    expect(X(c)).toBeCloseTo(sxy / sx, 8);
    teclas(c, 'f SST'); // CLEAR Σ, na tecla SST como na 12C
    expect(c.estado().registradores[1]).toBe('0');
    expect(nova('g 0').estado().erro?.codigo).toBe(2);
  });
});

describe('HP12C — serialização', () => {
  it('ida e volta e estabilidade (propriedade)', () => {
    const alfabeto = ['0', '1', '2', '5', '9', '.', 'CHS', 'EEX', 'ENTER', '+', '-', '*', '/', 'f', 'g', 'n', 'i', 'PV', 'PMT', 'FV', 'STO', 'RCL', 'x<>y', 'R↓', '%', 'Δ%', '1/x', 'CLx'];
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...alfabeto), { maxLength: 40 }), fc.constantFrom(...alfabeto), (seq, prox) => {
        const a = new Calculadora12C();
        seq.forEach((k) => a.tecla(k));
        const s = a.serializar();
        const b = Calculadora12C.restaurar(s);
        expect(b.estado()).toEqual(a.estado());
        expect(b.serializar()).toBe(s);
        a.tecla(prox); b.tecla(prox);
        expect(b.estado()).toEqual(a.estado());
      }),
      { numRuns: 300 },
    );
  });
});

describe('HP12C — propriedades TVM (ida e volta)', () => {
  const rel = (a: Decimal, b: Decimal, tol: string) =>
    a.minus(b).abs().lte(D(tol).times(Decimal.max(1, b.abs())));
  const caso = fc.record({
    n: fc.integer({ min: 1, max: 480 }),
    i: fc.integer({ min: 5, max: 800 }).map((v) => v / 100),
    pv: fc.integer({ min: 100, max: 1_000_000 }),
    k: fc.integer({ min: 1, max: 100 }).map((v) => v / 1000), // PMT = −pv·k·i/100 (sinais opostos)
    begin: fc.boolean(),
  });
  it('resolver cada variável a partir das outras quatro reproduz o original', () => {
    fc.assert(
      fc.property(caso, (c) => {
        const p0: ParamsTVM = {
          n: D(c.n), i: D(c.i), pv: D(c.pv), pmt: D(c.pv).times(c.k).times(c.i).div(100).neg(), fv: D(0),
          begin: c.begin, composto: false,
        };
        const fv = resolverTVM('fv', p0);
        const p = { ...p0, fv };
        expect(rel(resolverTVM('pv', { ...p, pv: D(0) }), p.pv, '1e-25')).toBe(true);
        expect(rel(resolverTVM('pmt', { ...p, pmt: D(0) }), p.pmt, '1e-25')).toBe(true);
        expect(rel(resolverTVM('n', { ...p, n: D(0) }), p.n, '1e-20')).toBe(true);
        // taxa: o resíduo da equação com a taxa encontrada reproduz o mesmo FV
        const i2 = resolverTVM('i', { ...p, i: D(0) });
        const fvDeVolta = resolverTVM('fv', { ...p, i: i2 });
        expect(rel(fvDeVolta, fv, '1e-15')).toBe(true);
      }),
      { numRuns: 80 },
    );
  });
  it('via teclado: PV recalculado a partir de FV exibido volta ao PV original', () => {
    fc.assert(
      fc.property(caso, (c) => {
        const pmt = (-(c.pv * c.k * c.i) / 100).toFixed(2);
        const k = nova(`${c.begin ? 'g 7' : 'g 8'} ${c.n} n ${c.i} i ${c.pv} PV ${pmt} PMT FV`);
        const fvStr = k.estado().pilha.x;
        fc.pre(Math.abs(Number(fvStr)) < 1e9); // cabe nos 10 dígitos de entrada
        const k2 = nova(`${c.begin ? 'g 7' : 'g 8'} ${c.n} n ${c.i} i ${pmt} PMT ${fvStr} FV PV`);
        expect(Math.abs(X(k2) - c.pv) / c.pv).toBeLessThan(1e-6);
      }),
      { numRuns: 60 },
    );
  });
});
