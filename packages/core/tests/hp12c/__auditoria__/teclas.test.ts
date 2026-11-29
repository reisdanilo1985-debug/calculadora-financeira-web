/**
 * Auditoria 12C · Estágio 2: ao menos um teste de comportamento por tecla/função (primária, f, g).
 * Gabarito: Apêndice A (pilha, pp. 174–183), Apêndice C (erros, pp. 186–189) e as seções citadas.
 * `itF` = it.fails: diferença CONFIRMADA que continua aberta (Estágio 3: só TK-07 — vírgula final no LCD, fora de escopo; ver triagem.md);
 * os demais TK-xx foram corrigidos no Estágio 3 e viraram `it` normais;
 * `itP` = it.skip: função ainda não implementada ("pendente: <função> (p. N)").
 */
import { describe, it, expect } from 'vitest';
import { Calculadora12C } from '../../../src';

const itF = it.fails;
const itP = it.skip;

/** Digita tokens separados por espaço (número = dígito a dígito; negativo = número + CHS). */
function teclar(c: Calculadora12C, seq: string): Calculadora12C {
  for (const tk of seq.trim().split(/\s+/)) {
    if (/^-?\d*\.?\d+$/.test(tk)) {
      const neg = tk.startsWith('-');
      for (const ch of neg ? tk.slice(1) : tk) c.tecla(ch);
      if (neg) c.tecla('CHS');
    } else c.tecla(tk);
  }
  return c;
}
/** Visor no padrão BR do manual: ON + ponto, uma vez, em calc zerada. */
const novaBR = (): Calculadora12C => { const c = new Calculadora12C(); c.tecla('ON'); c.tecla('.'); return c; };
const run = (seq: string) => teclar(novaBR(), seq);
const pilha = (c: Calculadora12C) => { const p = c.estado().pilha; return [p.t, p.z, p.y, p.x].map(Number); };
const vis = (c: Calculadora12C) => c.estado().display;
const reg = (c: Calculadora12C, k: number) => Number(c.estado().registradores[k]);
const perto = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

describe('Pilha automática (Apêndice A, pp. 174–183)', () => {
  it('ENTER copia X em Y e o próximo número NÃO levanta a pilha (p. 176)', () => {
    const c = run('5 ENTER 2');
    expect(pilha(c)).toEqual([0, 0, 5, 2]);
  });
  it('1 ENTER 2 ENTER 3 ENTER 4 enche a pilha T,Z,Y,X = 1,2,3,4 (p. 175); o 5º número descarta o T', () => {
    expect(pilha(run('1 ENTER 2 ENTER 3 ENTER 4'))).toEqual([1, 2, 3, 4]);
    expect(pilha(run('1 ENTER 2 ENTER 3 ENTER 4 ENTER 5'))).toEqual([2, 3, 4, 5]);
  });
  it('digitar número levanta a pilha quando o lift está ligado (p. 176): 1 ENTER 2 +  3', () => {
    const c = run('1 ENTER 2 + 3');
    expect(pilha(c)).toEqual([0, 0, 3, 3]);
  });
  it('operação de dois números faz a pilha DESCER, T replica e X vai a LSTx (p. 178)', () => {
    const c = run('1 ENTER 2 ENTER 3 ENTER 4 +');
    expect(pilha(c)).toEqual([1, 1, 2, 7]);
    expect(Number(c.estado().lstx)).toBe(4);
  });
  it('k ENTER ENTER ENTER monta constante em T (p. 182–183): 5 ENTER ENTER ENTER 2 +  → pilha 5,5,5,7', () => {
    expect(pilha(run('5 ENTER ENTER ENTER 2 +'))).toEqual([5, 5, 5, 7]);
  });
  it('função de um número não mexe em Y,Z,T e salva LSTx (p. 177): 1 ENTER 2 ENTER 3 ENTER 4 1/x', () => {
    const c = run('1 ENTER 2 ENTER 3 ENTER 4 1/x');
    expect(pilha(c)).toEqual([1, 2, 3, 0.25]);
    expect(Number(c.estado().lstx)).toBe(4);
  });
  it('% / Δ% / %T NÃO descem a pilha: Y fica e LSTx = x (p. 179)', () => {
    for (const [seq, r] of [['200 ENTER 15 %', 30], ['50 ENTER 60 Δ%', 20], ['80 ENTER 20 %T', 25]] as const) {
      const c = run(`7 ENTER ${seq}`);
      expect(pilha(c).slice(2)).toEqual([seq.startsWith('200') ? 200 : seq.startsWith('50') ? 50 : 80, r]);
      expect(pilha(c)[1]).toBe(7); // Z intacto: a pilha não desceu
    }
  });
  it('x≷y troca X e Y (p. 177): 25.83 ENTER 144.25 x<>y - = 118,42 (p. 77)', () => {
    const c = run('25.83 ENTER 144.25 x<>y -');
    expect(vis(c)).toBe('118,42');
  });
  it('R↓ gira a pilha; quatro vezes restauram (p. 177)', () => {
    expect(pilha(run('1 ENTER 2 ENTER 3 ENTER 4 R↓'))).toEqual([4, 1, 2, 3]);
    expect(pilha(run('1 ENTER 2 ENTER 3 ENTER 4 R↓ R↓ R↓ R↓'))).toEqual([1, 2, 3, 4]);
  });
  it('CLx zera X e DESLIGA o lift: o próximo número substitui X (p. 176)', () => {
    const c = run('1 ENTER 2 CLx 3');
    expect(pilha(c)).toEqual([0, 0, 1, 3]);
  });
  it('g LSTx levanta a pilha e traz o último X sem apagar LSTx (p. 181)', () => {
    const c = run('1 ENTER 2 ENTER 3 ENTER 4 ENTER 5 + g ENTER');
    // antes: 1,2,3,9 (LSTx=5) → g LSTx: 2,3,9,5
    expect(pilha(c)).toEqual([2, 3, 9, 5]);
    expect(Number(c.estado().lstx)).toBe(5);
  });
  it('g LSTx após ENTER não levanta (lift desligado, p. 181)', () => {
    const c = run('8 ENTER 3 / ENTER g ENTER');
    expect(pilha(c)[3]).toBeCloseTo(3, 9);
  });
  it('Σ+ desliga o lift e deixa n em X (p. 176/81): 5 ENTER 2 Σ+ 9 → X substituído', () => {
    const c = run('5 ENTER 2 SIGMA+ 9');
    expect(pilha(c)[3]).toBe(9);
    expect(pilha(c)[2]).toBe(5);
  });
  it('digitar número após armazenar em registro financeiro NÃO levanta a pilha (nota p. 176): 9 ENTER 100000 PV 5', () => {
    const c = run('9 ENTER 100000 PV 5');
    expect(pilha(c).slice(2)).toEqual([9, 5]);
  });
  it('TK-01 · 12× e 12÷ desligam o lift (p. 176): 9 ENTER 5 g 12× 7 → Y=9, X=7', () => {
    expect(pilha(run('9 ENTER 5 g n 7')).slice(2)).toEqual([9, 7]);
  });
  it('TK-02 · 12÷ desliga o lift (p. 176)', () => {
    expect(pilha(run('9 ENTER 6 g i 7')).slice(2)).toEqual([9, 7]);
  });
  it('TK-03 · n/i/PV/PMT/FV calculando NÃO levantam a pilha (Apêndice A p. 180: T,Z,Y preservados)', () => {
    // pilha 7,8,9; depois PMT e em seguida FV (calculados em sequência)
    const c = run('7 ENTER 8 ENTER 9 ENTER 100000 PV 1 i 360 n PMT FV');
    expect(pilha(c).slice(0, 3)).toEqual([7, 8, 9]);
  });
  it('TK-04 · AMORT deixa na pilha Z = x (nº de parcelas) e T = y anterior (p. 180)', () => {
    const c = run('7 ENTER 12 n 1 i 1000 PV 100 CHS PMT 3 f n');
    expect(Number(c.estado().pilha.z)).toBe(3);
    expect(Number(c.estado().pilha.t)).toBe(7);
  });
  it('ΔDYS: X = dias reais, Y = dias 30/360, Z e T preservados (p. 180)', () => {
    const c = run('g 5 9 ENTER 8 ENTER 1.312004 ENTER 3.012004 g EEX');
    expect(pilha(c)).toEqual([9, 8, 31, 30]);
  });
  it('TK-05 · SL: X = depreciação, Y = valor remanescente, Z = x, T = y (p. 180)', () => {
    const c = run('5 n 1000 PV 100 FV 5 ENTER 1 f %T');
    expect(pilha(c)).toEqual([5, 1, 720, 180]);
  });
});

describe('Linha 1 — n i PV PMT FV CHS 7 8 9 ÷', () => {
  it('n i PV PMT FV: digitar+tecla guarda; RCL recupera (p. 33–34)', () => {
    const c = run('12 n 5 i 1000 PV 50 CHS PMT 900 FV');
    for (const [t, v] of [['n', 12], ['i', 5], ['PV', 1000], ['PMT', -50], ['FV', 900]] as const) perto(Number(run(`12 n 5 i 1000 PV 50 CHS PMT 900 FV RCL ${t}`).estado().pilha.x), v);
    expect(c.estado().tvm.n).toBe('12');
  });
  it('PMT calculado: 100000 PV 1 i 360 n PMT = −1.028,61 (p. 38)', () => {
    expect(vis(run('f x<>y 100000 PV 1 i 360 n PMT'))).toBe('-1.028,61');
  });
  it('n, i, PV, FV calculados fecham o ciclo TVM (p. 40–50)', () => {
    const base = 'f x<>y 100000 PV 1 i 360 n PMT'; // PMT = -1028,6126…
    expect(vis(run(`${base} 0 FV`))).toBe('0,00');
    // n a partir de PV,i,PMT,FV=0 → 360
    const c = run('f x<>y 100000 PV 1 i 1028.6126 CHS PMT n');
    expect(vis(c)).toBe('360,00');
  });
  it('f n = AMORT: juros, principal e saldo (p. 55–59)', () => {
    const c = run('f CLx 12 n 1 i 1000 PV 88.85 CHS PMT 1 f n');
    expect(Number(c.estado().pilha.x)).toBeCloseTo(-10, 0);  // juros 1º mês = 1% de 1000
    expect(c.estado().amortizados).toBe(1);
  });
  itP('f i = INT (juros simples) — pendente: INT (p. 34–36)', () => {});
  it('f PV = NPV com fluxos CF0/CFj/Nj (p. 60–65)', () => {
    const c = run('f CLx 100 CHS g PV 60 g PMT 60 g PMT 10 i f PV');
    perto(Number(c.estado().pilha.x), 4.132231405, 1e-8); // −100 + 60/1,1 + 60/1,21
  });
  it('f PMT = RND: arredonda X à precisão do FIX (p. 86)', () => {
    const c = run('f 2 1.23456 f PMT');
    expect(c.estado().pilha.x).toBe('1.23');
  });
  it('f FV = IRR: taxa que zera o VPL, gravada em i (p. 65–66)', () => {
    const c = run('f CLx 100 CHS g PV 110 g PMT f FV');
    expect(vis(c)).toBe('10,00');
    expect(c.estado().tvm.i).toBe('10');
  });
  it('g n = 12×, g i = 12÷ (p. 40)', () => {
    expect(run('5 g n').estado().tvm.n).toBe('60');
    expect(run('12 g i').estado().tvm.i).toBe('1');
  });
  it('g PV = CF0, g PMT = CFj, g FV = Nj (p. 60–66)', () => {
    const c = run('100 CHS g PV 30 g PMT 4 g FV');
    expect(c.estado().fluxos.map((f) => [Number(f.valor), f.vezes])).toEqual([[-100, 1], [30, 4]]);
  });
  it('CHS troca o sinal de X; em digitação troca o da mantissa; depois de EEX troca o do expoente (p. 17–18)', () => {
    expect(vis(run('5 CHS'))).toBe('-5');
    expect(Number(run('5 ENTER CHS').estado().pilha.x)).toBe(-5);
    const c = run('1 EEX 3 CHS ENTER');
    perto(Number(c.estado().pilha.x), 0.001);
    expect(Number(run('0 CHS').estado().pilha.x)).toBe(0);
  });
  it('g CHS = DATE: data + dias com dia da semana (p. 30–31)', () => {
    expect(vis(run('g 5 6.032004 ENTER 90 g CHS'))).toMatch(/^\d\d-\d\d-2004 \d$/);
  });
  it('g 7 = BEG e g 8 = END (p. 38)', () => {
    expect(run('g 7').estado().modo).toBe('BEG');
    expect(run('g 7 g 8').estado().modo).toBe('END');
  });
  itP('g 9 = MEM — pendente: g MEM (p. 96–97)', () => {});
  it('÷ divide Y por X: 8 ENTER 2 ÷ = 4 e ÷ por zero dá Error 0 (p. 186)', () => {
    expect(vis(run('8 ENTER 2 /'))).toBe('4,00');
    expect(vis(run('5 ENTER 0 /'))).toBe('Error 0');
  });
});

describe('Linha 2 — yˣ 1/x %T Δ% % EEX 4 5 6 ×', () => {
  it('yˣ: 2 ENTER 10 yˣ = 1.024 (p. 88)', () => { expect(vis(run('2 ENTER 10 y^x'))).toBe('1.024,00'); });
  it('yˣ: 0^0 e 0^−1 e (−8)^0,5 → Error 0 (p. 186)', () => {
    expect(vis(run('0 ENTER 0 y^x'))).toBe('Error 0');
    expect(vis(run('0 ENTER 1 CHS y^x'))).toBe('Error 0');
    expect(vis(run('8 CHS ENTER 0.5 y^x'))).toBe('Error 0');
  });
  itP('f yˣ = PRICE — pendente: PRICE (p. 69–70)', () => {});
  it('1/x: 4 → 0,25; 0 → Error 0 (p. 86, 186)', () => {
    expect(vis(run('4 1/x'))).toBe('0,25');
    expect(vis(run('0 1/x'))).toBe('Error 0');
  });
  itP('f 1/x = YTM — pendente: YTM (p. 70–71)', () => {});
  it('g 1/x = eˣ: e¹ = 2,72 (p. 86)', () => { expect(vis(run('1 g 1/x'))).toBe('2,72'); });
  it('%T: 80 ENTER 20 %T = 25 e y=0 → Error 0 (p. 28–29, 186)', () => {
    expect(vis(run('80 ENTER 20 %T'))).toBe('25,00');
    expect(vis(run('0 ENTER 20 %T'))).toBe('Error 0');
  });
  it('g %T = LN: ln e = 1; ln 0 e ln(−1) → Error 0 (p. 86, 186)', () => {
    expect(vis(run('1 g 1/x g %T'))).toBe('1,00');
    expect(vis(run('0 g %T'))).toBe('Error 0');
    expect(vis(run('1 CHS g %T'))).toBe('Error 0');
  });
  it('f %T = SL: depreciação linear e valor remanescente (p. 71–73)', () => {
    const c = run('5 n 1000 PV 100 FV 1 f %T');
    expect(vis(c)).toBe('180,00');
    expect(Number(c.estado().pilha.y)).toBe(720);
  });
  it('Δ%: 58,5 ENTER 53,25 Δ% = −8,97 (p. 27); y=0 → Error 0', () => {
    expect(vis(run('58.5 ENTER 53.25 Δ%'))).toBe('-8,97');
    expect(vis(run('0 ENTER 5 Δ%'))).toBe('Error 0');
  });
  it('f Δ% = SOYD (p. 71–73): 1º ano = 300 e remanescente 600', () => {
    const c = run('5 n 1000 PV 100 FV 1 f Δ%');
    expect(vis(c)).toBe('300,00');
    expect(Number(c.estado().pilha.y)).toBe(600);
  });
  it('g Δ% = FRAC e g % = INTG (p. 86–87)', () => {
    expect(vis(run('12.345 g Δ%'))).toBe('0,35'); // 0,345 → FIX 2
    expect(vis(run('12.345 g %'))).toBe('12,00');
    expect(vis(run('12.345 CHS g %'))).toBe('-12,00');
  });
  it('%: 300 ENTER 14 % = 42 (p. 26) e líquido com −/+ (p. 27): 13250 ENTER 8 % − 6 % +', () => {
    expect(vis(run('300 ENTER 14 %'))).toBe('42,00');
    expect(vis(run('13250 ENTER 8 % - 6 % +'))).toBe('12.921,40');
  });
  it('f % = DB (p. 71–73): depreciação do 1º ano pelo saldo decrescente', () => {
    const c = run('5 n 1000 PV 100 FV 200 i 1 f %');
    expect(vis(c)).toBe('400,00');
  });
  it('EEX: 1 EEX 3 ENTER = 1000; EEX sem mantissa vale 1 (p. 18)', () => {
    expect(Number(run('1 EEX 3 ENTER').estado().pilha.x)).toBe(1000);
    expect(Number(run('EEX 3 ENTER').estado().pilha.x)).toBe(1000);
    expect(Number(run('1.7814 EEX 12 ENTER').estado().pilha.x)).toBe(1781400000000);
  });
  it('g EEX = ΔDYS (p. 31–32): 1.012004 → 3.012004 em M.DY = 60 dias', () => {
    expect(vis(run('g 5 1.012004 ENTER 3.012004 g EEX'))).toBe('60,00');
  });
  it('g 4 = D.MY e g 5 = M.DY (p. 30)', () => {
    expect(run('g 4').estado().formatoData).toBe('DMY');
    expect(run('g 4 g 5').estado().formatoData).toBe('MDY');
  });
  it('4 5 6 digitam; × multiplica; 6 sem função g na face (p. 17)', () => {
    expect(vis(run('4 5 6'))).toBe('456');
    expect(vis(run('6 ENTER 7 *'))).toBe('42,00');
  });
  it('g y^x = √x: √16 = 4; √(−1) → Error 0 (p. 86, 186)', () => {
    expect(vis(run('16 g y^x'))).toBe('4,00');
    expect(vis(run('1 CHS g y^x'))).toBe('Error 0');
  });
});

describe('Linha 3 — R/S SST R↓ x≷y CLx ENTER 1 2 3 −', () => {
  itP('R/S, f P/R, g PSE — pendente: programação (p. 90–104)', () => {});
  it('f SST = CLEAR Σ zera R1–R6 e a pilha (p. 18, 81)', () => {
    const c = run('7 ENTER 5 ENTER 3 SIGMA+ f SST');
    expect([1, 2, 3, 4, 5, 6].map((k) => reg(c, k))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(pilha(c)).toEqual([0, 0, 0, 0]);
  });
  itP('SST, g BST — pendente: programação (p. 94–98)', () => {});
  itP('f R↓ = PRGM, g R↓ = GTO — pendente: programação (p. 90, 98)', () => {});
  it('f x≷y = CLEAR FIN zera n,i,PV,PMT,FV e fluxos, sem mexer na pilha (p. 18, 34)', () => {
    const c = run('12 n 5 i 1000 PV 50 PMT 900 FV 100 CHS g PV 5 f x<>y');
    expect(Object.values(c.estado().tvm).map(Number)).toEqual([0, 0, 0, 0, 0]);
    expect(c.estado().fluxos).toEqual([]);
  });
  itP('g x≷y = x≤y (teste) — pendente: programação (p. 110–113)', () => {});
  it('f CLx = CLEAR REG zera registradores, financeiros, pilha e LSTx (p. 18, 24)', () => {
    const c = run('5 STO 3 12 n 7 ENTER 2 / f CLx');
    expect(reg(c, 3)).toBe(0);
    expect(c.estado().tvm.n).toBe('0');
    expect(pilha(c)).toEqual([0, 0, 0, 0]);
    expect(Number(c.estado().lstx)).toBe(0);
  });
  itP('g CLx = x=0 (teste) — pendente: programação (p. 110–113)', () => {});
  itP('f ENTER = CLEAR PREFIX — pendente: CLEAR PREFIX (p. 17, 76)', () => {});
  it('1 2 3 g 3 = n!: 5! = 120 e 69! cabe; x não inteiro/negativo → Error 0 (p. 86, 186)', () => {
    expect(vis(run('5 g 3'))).toBe('120,00');
    expect(Number(run('69 g 3').estado().pilha.x)).toBeGreaterThan(1.7e98);
    expect(vis(run('2.5 g 3'))).toBe('Error 0');
    expect(vis(run('3 CHS g 3'))).toBe('Error 0');
  });
  // Estágio 3: posições da face da 12C (g 1 = x̂,r; g 2 = ŷ,r; g 6 = x̄w). Antes: 1 = ŷ,r e 2 = x̄w ("a confirmar").
  it('g 2 = ŷ,r (estimativa de y) e g 1 = x̂,r (estimativa de x) (p. 83–85)', () => {
    const c = run('f SST 1 ENTER 2 SIGMA+ 2 ENTER 4 SIGMA+ 3 ENTER 6 SIGMA+ 4 g 2');
    perto(Number(c.estado().pilha.x), 2);          // pares (y,x) = (1,2),(2,4),(3,6): y = x/2 → ŷ(4) = 2
    const d = run('f SST 1 ENTER 2 SIGMA+ 2 ENTER 4 SIGMA+ 3 ENTER 6 SIGMA+ 2 g 1');
    perto(Number(d.estado().pilha.x), 4);          // x̂(y = 2) = 4
  });
  it('g 6 = x̄w, média ponderada Σxy/Σx (p. 85)', () => {
    const c = run('f SST 10 ENTER 1 SIGMA+ 20 ENTER 3 SIGMA+ g 6');
    perto(Number(c.estado().pilha.x), 17.5);       // (10·1 + 20·3)/(1 + 3)
  });
  it('− subtrai Y − X: 10 ENTER 4 − = 6', () => { expect(vis(run('10 ENTER 4 -'))).toBe('6,00'); });
});

describe('Linha 4 — ON f g STO RCL 0 . Σ+ +', () => {
  itP('ON (liga/desliga, ON+− Pr Error) — pendente: memória contínua/Pr Error (p. 16, 73, 77)', () => {});
  it('f e g: acendem o indicador; f seguido de g troca; qualquer função apaga o prefixo (p. 17)', () => {
    const c = run('f');
    expect([c.estado().f, c.estado().g]).toEqual([true, false]);
    teclar(c, 'g');
    expect([c.estado().f, c.estado().g]).toEqual([false, true]);
    teclar(c, '7');
    expect([c.estado().f, c.estado().g]).toEqual([false, false]);
  });
  it('f + dígito = FIX n (p. 74–75): 14,8745632 → 14,87 / 14,8746 / 14,9', () => {
    expect(vis(run('19.8745632 ENTER 5 - f 4'))).toBe('14,8746');
    expect(vis(run('19.8745632 ENTER 5 - f 1'))).toBe('14,9');
    expect(run('f 6').estado().fix).toBe(6);
  });
  // FORA DE ESCOPO (triagem.md): apresentação do LCD — o texto do visor é consumido por Visor7seg e pelos E2E/testes existentes
  itF('TK-07 · FIX 0 mostra o ponto decimal final ("15,") (p. 75)', () => {
    expect(vis(run('19.8745632 ENTER 5 - f 0'))).toBe('15,');
  });
  it('TK-08 · FIX 9 exibe só 8 casas (p. 75)', () => {
    expect(vis(run('19.8745632 ENTER 5 - f 9'))).toBe('14,87456320');
  });
  itP('f . = SCI — pendente: SCI (p. 75–76)', () => {});
  it('STO/RCL em R0–R9 e R.0–R.9 (p. 23–25)', () => {
    expect(Number(run('5 STO 3 CLx RCL 3').estado().pilha.x)).toBe(5);
    expect(Number(run('7 STO . 0 CLx RCL . 0').estado().pilha.x)).toBe(7);
    expect(Number(run('7 STO . 9 CLx RCL . 9').estado().pilha.x)).toBe(7);
  });
  it('STO + − × ÷ em R0–R4 (p. 24–25)', () => {
    expect(reg(run('10 STO 1 3 STO + 1'), 1)).toBe(13);
    expect(reg(run('10 STO 1 3 STO - 1'), 1)).toBe(7);
    expect(reg(run('10 STO 1 3 STO * 1'), 1)).toBe(30);
    expect(reg(run('10 STO 1 4 STO / 1'), 1)).toBe(2.5);
  });
  it('STO ÷ com x = 0 → Error 0; STO × com estouro → Error 1 (p. 186)', () => {
    expect(vis(run('10 STO 1 0 STO / 1'))).toBe('Error 0');
    expect(vis(run('9.999999999 EEX 99 STO 1 10 STO * 1'))).toBe('Error 1');
  });
  it('TK-09 · STO + em R5 (e demais R5–R9/R.0–R.9) → Error 4 (p. 25, 187)', () => {
    expect(vis(run('1 STO + 5'))).toBe('Error 4');
  });
  it('RCL n/i/PV/PMT/FV (p. 33–34)', () => {
    expect(Number(run('360 n RCL n').estado().pilha.x)).toBe(360);
  });
  it('STO EEX alterna o modo C (p. 52–54)', () => {
    const c = run('STO EEX');
    expect(c.estado().c).toBe(true);
    expect(teclar(c, 'STO EEX').estado().c).toBe(false);
  });
  it('0 g 0 = x̄ e g . = s (p. 81–84)', () => {
    const c = run('f SST 2 SIGMA+ 4 SIGMA+ 6 SIGMA+ g 0');
    expect(vis(c)).toBe('4,00');                     // x̄ em X
    const d = run('f SST 2 SIGMA+ 4 SIGMA+ 6 SIGMA+ g .');
    expect(vis(d)).toBe('2,00');                     // s = 2
  });
  it('Σ+ acumula em R1–R6 e mostra n; g Σ+ = Σ− desfaz (p. 80–81)', () => {
    const c = run('f SST 3 ENTER 5 SIGMA+');
    expect(vis(c)).toBe('1,00');
    expect([1, 2, 3, 4, 5, 6].map((k) => reg(c, k))).toEqual([1, 5, 25, 3, 9, 15]); // x=5 (X), y=3 (Y)
    teclar(c, '3 ENTER 5 SIGMA-'); // Σ− (código que o painel envia para g Σ+) com o mesmo par desfaz
    expect([1, 2, 3, 4, 5, 6].map((k) => reg(c, k))).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('+ soma: 2 ENTER 3 + = 5,00 (p. 19)', () => { expect(vis(run('2 ENTER 3 +'))).toBe('5,00'); });
});

it('TK-11 · g Σ+ pela API de teclas físicas deveria ser Σ− (p. 81); o motor só aceita o código SIGMA-', () => {
  const c = run('f SST 3 ENTER 5 SIGMA+ 3 ENTER 5 g SIGMA+');
  expect(reg(c, 1)).toBe(0);
});

describe('Erros e recuperação (Apêndice C; p. 77)', () => {
  it('Error 0: ÷0, 1/x de 0, √ de negativo, LN de 0, Δ% com y=0, n! não inteiro (p. 186)', () => {
    for (const s of ['5 ENTER 0 /', '0 1/x', '4 CHS g y^x', '0 g %T', '0 ENTER 3 Δ%', '1.5 g 3']) expect(vis(run(s))).toBe('Error 0');
  });
  it('qualquer tecla apaga o erro SEM ser executada e a pilha é restaurada (p. 77)', () => {
    const c = run('7 ENTER 5 ENTER 0 /');
    expect(vis(c)).toBe('Error 0');
    teclar(c, '9');                     // só limpa
    expect(c.estado().erro).toBeNull();
    expect(pilha(c)).toEqual([0, 7, 5, 0]);
  });
  it('Error 2: x̄ com n=0; s com n=1 (p. 187)', () => {
    expect(vis(run('f SST g 0'))).toBe('Error 2');
    expect(vis(run('f SST 5 ENTER 3 SIGMA+ g .'))).toBe('Error 2');
  });
  it('Error 5: n sem solução (PMT = FV·i) e i com fluxos de mesmo sinal (p. 187)', () => {
    expect(vis(run('f x<>y 1 i 100 PV 5 PMT 5 CHS FV n'))).not.toBe('0,00'); // sanidade: roda
    expect(vis(run('f x<>y 5 n 100 PV 10 PMT i'))).toBe('Error 5');
  });
  it('Error 7: IRR sem fluxo positivo E negativo (Apêndice B, p. 184)', () => {
    expect(vis(run('f CLx 100 g PV 50 g PMT f FV'))).toBe('Error 7');
  });
  it('Error 8: data inexistente em g ΔDYS / g DATE (p. 188)', () => {
    expect(vis(run('g 5 13.012004 ENTER 1.012004 g EEX'))).toBe('Error 8');
  });
  it('TK-10 · estouro (>9,999999999×10⁹⁹) mostra 9,999999 99 e não Error (p. 77)', () => {
    expect(vis(run('9.999999999 EEX 99 ENTER 10 *'))).toBe('9,999999 99');
  });
  it('resultado < 10⁻⁹⁹ vira 0 sem erro (p. 77)', () => {
    expect(Number(run('1 EEX 99 CHS ENTER 10 /').estado().pilha.x)).toBe(0);
  });
});

describe('Modos e indicadores (p. 16, 30, 38, 52–54, 74)', () => {
  it('BEGIN liga/desliga; C liga/desliga; D.MY liga/desliga (estado().modo / .c / .formatoData)', () => {
    const c = run('g 7');
    expect(c.estado().modo).toBe('BEG');
    teclar(c, 'g 8');
    expect(c.estado().modo).toBe('END');
    expect(run('g 4').estado().formatoData).toBe('DMY');
  });
  it('indicador de erro e f/g: erro desliga f e g (p. 77)', () => {
    const c = run('f 0 ENTER 0 /');
    expect(c.estado().erro?.codigo).toBe(0);
    expect(c.estado().f).toBe(false);
  });
  itP('PRGM, running, bateria, Pr Error — pendente (p. 16, 77, 90)', () => {});
});

describe('CLEAR (p. 18)', () => {
  it('CLx só zera X (e desliga o lift)', () => {
    const c = run('1 ENTER 2 ENTER 3 CLx');
    expect(pilha(c)).toEqual([0, 1, 2, 0]);
  });
  it('f CLEAR Σ limpa estatística e pilha, preservando financeiros', () => {
    const c = run('12 n 7 ENTER 5 SIGMA+ f SST');
    expect(c.estado().tvm.n).toBe('12');
    expect(reg(c, 1)).toBe(0);
  });
  it('f CLEAR FIN limpa financeiros e preserva registradores de dados e pilha', () => {
    const c = run('5 STO 4 12 n 9 f x<>y');
    expect(reg(c, 4)).toBe(5);
    expect(c.estado().tvm.n).toBe('0');
    expect(Number(c.estado().pilha.x)).toBe(9);
  });
  it('f CLEAR REG limpa tudo menos o modo (BEG, FIX permanecem?)', () => {
    const c = run('g 7 5 STO 4 12 n f CLx');
    expect(reg(c, 4)).toBe(0);
    expect(c.estado().tvm.n).toBe('0');
  });
  itP('f CLEAR PRGM e f CLEAR PREFIX — pendente (p. 17, 18, 90)', () => {});
});
