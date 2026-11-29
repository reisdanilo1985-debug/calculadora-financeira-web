/**
 * Auditoria 12C · Estágio 3: testes das correções (escritos antes das mudanças no motor; cada bloco cita o manual).
 * Valores esperados vêm do manual ou de contas independentes (frações exatas em Python), nunca do próprio motor.
 */
import { describe, it, expect } from 'vitest';
import { Calculadora12C, depreciacaoDB, depreciacaoSL, depreciacaoSOYD, amortizar } from '../../../src';
import { D } from '../../../src/hp12c/numero';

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
const X = (c: Calculadora12C) => Number(c.estado().pilha.x);
const vis = (c: Calculadora12C) => c.estado().display;
const perto = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));

// pares do exemplo da p. 84–85: y = horas (32…), x = vendas (17000…)
const DADOS_P84 = 'f SST 32 ENTER 17000 SIGMA+ 40 ENTER 25000 SIGMA+ 45 ENTER 26000 SIGMA+ 40 ENTER 20000 SIGMA+ 38 ENTER 21000 SIGMA+ 50 ENTER 28000 SIGMA+ 35 ENTER 15000 SIGMA+';
const A_P84 = 15.549180327868852, B_P84 = 0.0011260245901639344, R_P84 = 0.9005244665940935; // frações exatas (Python)

describe('G1 · BEG/END/D.MY/M.DY (pp. 12, 31, 41)', () => {
  it('g BEG entre PMT e PV não interrompe a sequência: PV CALCULA (p. 12)', () => {
    const c = run('f x<>y 4 g n 6 g i 500 PMT g 7 PV');
    expect(vis(c)).toBe('-21.396,61');
  });
  it('mesma coisa com g END (p. 41): 10,5 g 12÷ 35000 PV 325 CHS PMT g END n → 328', () => {
    expect(vis(run('f x<>y 10.5 g i 35000 PV 325 CHS PMT g 8 n'))).toBe('328,00');
  });
  it('se há dígitos em digitação, g BEG os encerra e a tecla financeira seguinte GRAVA', () => {
    const c = run('500 PMT 3 g 7 PV');
    expect(c.estado().tvm.pv).toBe('3');
    expect(c.estado().modo).toBe('BEG');
  });
  it('g D.MY encerra a digitação: o número seguinte começa uma entrada nova (p. 31)', () => {
    const c = run('7.042004 g 4 14.052004');
    expect(pilha(c).slice(2)).toEqual([7.042004, 14.052004]);
  });
  it('qualquer outra tecla entre as financeiras ainda quebra a sequência (CLx → n GRAVA 0)', () => {
    expect(run('100000 PV 1 i 360 n PMT CLx n').estado().tvm.n).toBe('0');
  });
});

describe('G2 · fluxos de caixa nos registradores (pp. 61–69)', () => {
  const P64 = 'f CLx 79000 CHS g PV 14000 g PMT 11000 g PMT 10000 g PMT 3 g FV 9100 g PMT 9000 g PMT 2 g FV 4500 g PMT 100000 g PMT';
  it('CF0 em R0, CFj em Rj, n = nº de CFj e Nj em registros próprios', () => {
    const c = run(P64);
    const r = c.estado().registradores.map(Number);
    expect(r.slice(0, 8)).toEqual([-79000, 14000, 11000, 10000, 9100, 9000, 4500, 100000]);
    expect(c.estado().tvm.n).toBe('7');
  });
  it('VPL fica também em PV e NPV só substitui X (p. 61, 180)', () => {
    const c = run(P64 + ' 3 ENTER 4 ENTER 5 ENTER 13.5 i f PV');
    perto(X(c), 907.77, 1e-5);
    expect(pilha(c).slice(0, 3)).toEqual([3, 4, 5]);
    perto(Number(c.estado().tvm.pv), 907.774, 1e-3);
    expect(c.estado().tvm.n).toBe('7'); // NPV e IRR não mudam n (p. 67)
  });
  it('IRR grava i e só substitui X', () => {
    const c = run(P64 + ' 3 ENTER 4 ENTER 5 ENTER f FV');
    perto(X(c), 13.72, 1e-3);
    expect(c.estado().tvm.i).toBe(c.estado().pilha.x);
    expect(pilha(c).slice(0, 2)).toEqual([3, 4]);
  });
  it('RCL g CFj / RCL g Nj percorrem os fluxos de trás para frente e decrementam n (p. 66–68)', () => {
    const c = run(P64);
    const lido: number[] = [];
    for (let k = 7; k >= 0; k--) {
      teclar(c, 'RCL g FV'); lido.push(X(c));        // Nk
      teclar(c, 'RCL g PMT'); lido.push(X(c));       // CFk (e n--)
    }
    expect(lido).toEqual([1, 100000, 1, 4500, 2, 9000, 1, 9100, 3, 10000, 1, 11000, 1, 14000, 1, -79000]); // N7 CF7 … N0 CF0 (p. 67–68)
    expect(c.estado().tvm.n).toBe('-1');
    teclar(c, '7 n f PV'); // n restaurado: o VPL volta a ser calculado com os 7 fluxos
    expect(c.estado().erro).toBeNull();
  });
  it('RCL 5 = CF5 e 5 n RCL g Nj = N5 (p. 67)', () => {
    const c = run(P64 + ' RCL 5');
    expect(X(c)).toBe(9000);
    teclar(c, '5 n RCL g FV');
    expect(X(c)).toBe(2);
  });
  it('RCL g <outra tecla> cancela sem executar a tecla (não grava PMT)', () => {
    const c = run('5 PMT RCL g n');
    expect(c.estado().tvm.pmt).toBe('5');
    expect(c.estado().tvm.n).toBe('0');
    expect(c.estado().g).toBe(false);
  });
  it('CF0 + 20 CFj: CF20 fica em FV; o 21º CFj → Error 6 (p. 61, 63)', () => {
    const c = run('0 g PV');
    for (let k = 1; k <= 20; k++) teclar(c, `${k} g PMT`);
    expect(c.estado().tvm.n).toBe('20');
    expect(c.estado().tvm.fv).toBe('20');
    teclar(c, '21 g PMT');
    expect(vis(c)).toBe('Error 6');
  });
  it('Nj inválido → Error 6; Nj de 0 a 99 inteiro vale (p. 188)', () => {
    for (const nj of ['1 CHS', '2.5', '100']) expect(vis(run(`100 CHS g PV 10 g PMT ${nj} g FV`))).toBe('Error 6');
    expect(vis(run('100 CHS g PV 10 g PMT 99 g FV')).startsWith('Error')).toBe(false);
  });
  it('n inválido para NPV/IRR → Error 6 (p. 188)', () => {
    expect(vis(run('f CLx 10 i 21 n f PV'))).toBe('Error 6');
    expect(vis(run('f CLx 5.5 n f FV'))).toBe('Error 6');
    expect(vis(run('f CLx 1 CHS n f FV'))).toBe('Error 6');
  });
  it('STO em R2 altera CF2 (p. 68) e serializar/restaurar preserva os fluxos', () => {
    const c = run(P64 + ' 9000 STO 2 13.5 i f PV');
    perto(X(c), -644.75, 1e-5);
    const d = Calculadora12C.restaurar(c.serializar());
    teclar(d, 'f PV');
    perto(X(d), -644.75, 1e-5);
  });
  it('estado salvo no formato antigo (lista de fluxos) é migrado para os registradores', () => {
    const o = JSON.parse(run('100 CHS g PV 60 g PMT 2 g FV 10 i').serializar());
    delete o.nj;
    o.fluxos = [{ valor: '-100', vezes: 1 }, { valor: '60', vezes: 2 }];
    o.reg[0] = '0'; o.tvm.n = '0';
    const c = Calculadora12C.restaurar(JSON.stringify(o));
    teclar(c, 'f PV');
    perto(X(c), -100 + 60 / 1.1 + 60 / 1.21, 1e-8);
  });
});

describe('Pilha (pp. 176, 180)', () => {
  it('12× / 12÷ desligam o lift (p. 176)', () => {
    expect(pilha(run('9 ENTER 5 g n 7')).slice(2)).toEqual([9, 7]);
    expect(pilha(run('9 ENTER 6 g i 7')).slice(2)).toEqual([9, 7]);
  });
  it('AMORT: X = juros, Y = principal, Z = x e T = y anterior (p. 180)', () => {
    const c = run('7 ENTER 12 n 1 i 1000 PV 100 CHS PMT 3 f n');
    const [t, z] = pilha(c);
    expect([t, z]).toEqual([7, 3]);
  });
  it('ŷ,r e x̂,r: consomem x e devolvem dois valores — o y anterior fica em Z (p. 84–85)', () => {
    const c = run(DADOS_P84 + ' 1 ENTER 0 g 2');
    const [, z, y, x] = pilha(c);
    perto(x, A_P84, 1e-9); perto(y, R_P84, 1e-9);
    expect(z).toBe(1);
  });
  it('p. 85: B = ŷ(1) − ŷ(0) pela sequência 0 ŷ,r 1 ŷ,r x<>y R↓ x<>y −', () => {
    const c = run(DADOS_P84 + ' 0 g 2 1 g 2 x<>y R↓ x<>y -');
    // a subtração de dois valores de 10 dígitos (15,55030635 − 15,54918033) deixa ~4,6e-9 de erro absoluto, como na 12C
    perto(X(c), B_P84, 1e-7); // valor ≈ 0,0011260; o visor FIX 2 mostra 0,00 (o manual imprime 0,001 por engano)
    expect(vis(c)).toBe('0,00');
  });
});

describe('Estatística (pp. 83–86, 187, 197)', () => {
  it('x̂ do manual: 48 g x̂,r → 28.818,93 e a conta inversa ŷ(x̂) = 48', () => {
    const c = run(DADOS_P84 + ' 48 g 1');
    expect(vis(c)).toBe('28.818,93');
    perto(X(c), 28818.926296633304, 1e-9);
    const d = run(DADOS_P84 + ' 48 g 1 g 2');
    perto(X(d), 48, 1e-9);
    perto(Number(d.estado().pilha.y), R_P84, 1e-9);
  });
  it('x̂,r com y constante → Error 2 (p. 187)', () => {
    expect(vis(run('f SST 5 ENTER 1 SIGMA+ 5 ENTER 2 SIGMA+ 3 g 1'))).toBe('Error 2');
  });
  it('x̄w = Σxy/Σx (valor em Y, peso em X): 1,19 do manual e Error 2 se Σx = 0 (p. 85, 187)', () => {
    expect(vis(run('f SST 1.16 ENTER 15 SIGMA+ 1.24 ENTER 7 SIGMA+ 1.20 ENTER 10 SIGMA+ 1.18 ENTER 17 SIGMA+ g 6'))).toBe('1,19');
    expect(vis(run('f SST 5 ENTER 0 SIGMA+ g 6'))).toBe('Error 2');
    expect(vis(run('f SST 0 ENTER 5 SIGMA+ g 6'))).toBe('0,00'); // Σy = 0 NÃO é erro (a condição é Σx = 0)
  });
});

describe('Códigos de erro (Apêndice C, pp. 186–188)', () => {
  it('STO aritmético só em R0–R4; R5–R9 e R.0–R.9 → Error 4; gravar sem aritmética vale em todos', () => {
    for (const reg of ['5', '9', '. 0', '. 9']) for (const op of ['+', '-', '*', '/']) expect(vis(run(`1 STO ${op} ${reg}`))).toBe('Error 4');
    expect(vis(run('1 STO + 4'))).toBe('1,00');
    expect(X(run('7 STO 5 CLx RCL 5'))).toBe(7);
    expect(X(run('7 STO . 9 CLx RCL . 9'))).toBe(7);
  });
  it('STO ÷ 0 em R0–R4 → Error 0; estouro de STO aritmético → Error 1; 12× estoura → Error 1', () => {
    expect(vis(run('5 STO 3 0 STO / 3'))).toBe('Error 0');
    expect(vis(run('9.999999999 EEX 99 STO 3 9.999999999 EEX 99 STO + 3'))).toBe('Error 1');
    expect(vis(run('9.999999999 EEX 99 g n'))).toBe('Error 1');
  });
  it('AMORT com x ≤ 0 ou não inteiro → Error 5', () => {
    for (const q of ['0', '2.5', '1 CHS']) expect(vis(run(`12 n 1 i 1000 PV PMT ${q} f n`))).toBe('Error 5');
  });
  it('SL n ≤ 0, SOYD n > 10^10, DB x ≤ 0 ou não inteiro → Error 5', () => {
    expect(vis(run('0 n 1000 PV 100 FV 1 f %T'))).toBe('Error 5');
    expect(vis(run('1 EEX 11 n 1000 PV 100 FV 1 f Δ%'))).toBe('Error 5');
    expect(vis(run('5 n 1000 PV 100 FV 20 i 0 f %'))).toBe('Error 5');
    expect(vis(run('5 n 1000 PV 100 FV 20 i 2.5 f %'))).toBe('Error 5');
  });
});

describe('Overflow e formato do mostrador (pp. 75–77)', () => {
  it('estouro para o cálculo e mostra ±9,999999 99 (p. 77); o valor guardado é ±9,999999999×10^99', () => {
    const c = run('9.999999999 EEX 99 ENTER 10 *');
    expect(vis(c)).toBe('9,999999 99');
    expect(Number(c.estado().pilha.x)).toBe(9.999999999e99);
    expect(vis(run('9.999999999 EEX 99 ENTER 10 * CHS'))).toBe('-9,999999 99');
    expect(vis(run('70 g 3'))).toBe('9,999999 99'); // 70! estoura
  });
  it('notação científica automática: 7 dígitos de mantissa e expoente de 2 dígitos (p. 76)', () => {
    expect(vis(run('1 EEX 12 ENTER'))).toBe('1,000000 12');
    expect(vis(run('69 g 3'))).toBe('1,711225 98');
  });
  it('FIX 9 mostra no máximo 10 dígitos no total (p. 75)', () => {
    expect(vis(run('14.8745632 f 9'))).toBe('14,87456320');
    expect(vis(run('0.123456789 f 9'))).toBe('0,123456789');
    expect(vis(run('123456789 f 9'))).toBe('123.456.789,0');
    expect(vis(run('1.5 f 9'))).toBe('1,500000000');
  });
});

describe('TVM · n arredondado (p. 41)', () => {
  it('fração de n menor que 0,005 arredonda para baixo; a partir daí, para cima', () => {
    // n = ln(1,099)/ln(1,1) = 1,000955…
    expect(vis(run('100 PV 10 i 109.9 CHS PMT n'))).toBe('1,00');
    // n = ln(1,2)/ln(1,1) = 1,9128… → 2
    expect(vis(run('100 PV 10 i 120 CHS FV n'))).toBe('2,00');
  });
});

describe('AMORT · sinal dos juros (Apêndice D, p. 191)', () => {
  it('PV negativo e PMT positivo: INT = |PV·i| com o sinal do PMT em todas as parcelas', () => {
    const c = run('1 i 100 CHS PV 150 PMT 0 n 2 f n');
    perto(X(c), 1.49, 1e-12);                       // 1,00 + 0,49
    perto(Number(c.estado().pilha.y), 298.51, 1e-12); // (150 − 1) + (150 − 0,49)
    perto(Number(c.estado().tvm.pv), 198.51, 1e-12);
  });
  it('simetria: trocar os sinais de PV e PMT troca os sinais de juros, principal e saldo', () => {
    for (const [pv, pmt] of [[1000, -100], [250.5, -30.25], [99999.99, -1234.56]]) {
      const a = amortizar({ saldo: new D(pv), pmt: new D(pmt), i: new D(1.5), begin: false, jaAmortizados: 0, quantidade: 7, casas: 2 });
      const b = amortizar({ saldo: new D(-pv), pmt: new D(-pmt), i: new D(1.5), begin: false, jaAmortizados: 0, quantidade: 7, casas: 2 });
      expect(b.juros.eq(a.juros.neg())).toBe(true);
      expect(b.principal.eq(a.principal.neg())).toBe(true);
      expect(b.saldo.eq(a.saldo.neg())).toBe(true);
    }
  });
});

describe('Depreciação · fórmulas do Apêndice D (pp. 195–196)', () => {
  it('SOYD com vida fracionária: V = 2,5, base 900 → ano 1 = 500 e restante 400', () => {
    // SOYD_V = (W+1)(W+2F)/2 = 3·3/2 = 4,5; DPN1 = (2,5 − 1 + 1)/4,5 · 900 = 500
    const r = depreciacaoSOYD(new D(2.5), new D(1000), new D(100), new D(1));
    expect(r.depreciacao.toNumber()).toBeCloseTo(500, 9);
    expect(r.restante.toNumber()).toBeCloseTo(400, 9);
    expect(vis(run('2.5 n 1000 PV 100 FV 1 f Δ%'))).toBe('500,00');
  });
  it('SL com vida fracionária: (1000 − 100)/2,5 = 360', () => {
    expect(depreciacaoSL(new D(2.5), new D(1000), new D(100), new D(1)).depreciacao.toNumber()).toBeCloseTo(360, 9);
  });
  it('forma fechada = laço ano a ano (diferencial, vidas e anos pequenos)', () => {
    const laco = (V: number, custo: number, resid: number, fator: number, j: number) => {
      const f = fator / 100 / V;
      let valor = custo, dep = 0;
      for (let k = 1; k <= j; k++) { dep = Math.min(valor * f, Math.max(valor - resid, 0)); valor -= dep; }
      return { dep, restante: valor - resid };
    };
    for (const [V, custo, resid, fator] of [[5, 1000, 100, 200], [10, 5000, 0, 150], [3, 800, 700, 300], [7, 1e6, 12345.67, 100], [4, 100, 200, 200]]) {
      for (let j = 1; j <= V; j++) {
        const a = depreciacaoDB(new D(V), new D(custo), new D(resid), new D(fator), new D(j));
        const b = laco(V, custo, resid, fator, j);
        expect(a.depreciacao.toNumber()).toBeCloseTo(b.dep, 6);
        expect(a.restante.toNumber()).toBeCloseTo(b.restante, 6);
      }
    }
  });
  it('vida de 10^10 anos não trava (sem laço proporcional a n)', () => {
    const t0 = Date.now();
    const a = depreciacaoSOYD(new D('1e10'), new D(1000), new D(0), new D('5e9'));
    const b = depreciacaoDB(new D('1e10'), new D(1000), new D(0), new D(200), new D('5e9'));
    expect(a.depreciacao.gt(0)).toBe(true);
    expect(b.restante.gte(0)).toBe(true);
    expect(Date.now() - t0).toBeLessThan(500);
  });
});

describe('Prefixos (p. 17)', () => {
  it('STO seguido de f e ENTER (CLEAR PREFIX) cancela o STO: ENTER não executa', () => {
    const c = run('5 STO f ENTER');
    expect(pilha(c)).toEqual([0, 0, 0, 5]);
    expect(c.estado().f).toBe(false);
    expect(c.estado().erro).toBeNull();
  });
});

describe('STO n/i/PV/PMT/FV (índice de teclas, p. 209)', () => {
  it('STO PV guarda X no registrador financeiro sem calcular, e RCL PV o devolve', () => {
    const c = run('1000 STO PV CLx RCL PV');
    expect(X(c)).toBe(1000);
    expect(c.estado().tvm.pv).toBe('1000');
  });
  it('depois de STO PV a tecla financeira seguinte GRAVA (não calcula)', () => {
    const c = run('100000 PV 1 i 360 n STO PMT');
    expect(c.estado().tvm.pmt).toBe('360');
  });
});

describe('s com variância negativa e prefixos f/g + STO/RCL (pp. 17, 176, 187)', () => {
  it('2 STO 1 10 STO 2 1 STO 3 g s → Error 2: nΣx² − (Σx)² = 2·1 − 100 < 0 (p. 187)', () => {
    expect(vis(run('2 STO 1 10 STO 2 1 STO 3 g .'))).toBe('Error 2');
  });
  it('dados constantes (variância 0, sem ruído) NÃO dão erro: s = 0', () => {
    const c = run('f SST 5 ENTER 3 SIGMA+ 5 ENTER 3 SIGMA+ 5 ENTER 3 SIGMA+ g .');
    expect(vis(c)).toBe('0,00');
    const d = run('f SST 1 ENTER 0.3333333333 SIGMA+ 1 ENTER 0.3333333333 SIGMA+ 1 ENTER 0.3333333333 SIGMA+ g .');
    expect(vis(d)).toBe('0,00');
  });
  it('STO/RCL são teclas de prefixo: depois de f ou g, desligam o f/g e valem no lugar (p. 17, 176)', () => {
    expect(X(run('5 f STO 1 CLx RCL 1'))).toBe(5);
    expect(X(run('5 g STO 2 CLx RCL 2'))).toBe(5);
    expect(X(run('7 STO 3 CLx f RCL 3'))).toBe(7);
    const c = run('5 f STO 1');
    expect(c.estado().f).toBe(false);
  });
});

describe('Pendências registradas no Estágio 3 (it.skip com motivo; ver triagem.md)', () => {
  it.skip('pendente: TIR com estimativa e continuação (RCL g R/S) e Error 3 de TIR complexa (Apêndice B, pp. 184–185)', () => {});
  it.skip('pendente: f . = SCI (p. 76) e mantissa de 10 dígitos com f CLEAR PREFIX segurada (pp. 17, 76)', () => {});
  it.skip('pendente: ON + . alterna separadores decimal/milhar (p. 17) e running piscando (pp. 12, 77)', () => {});
  it.skip('pendente: RCL g 12÷ / RCL g 12× / RCL g R/S (pp. 135, 158, 185) — hoje cancelam sem executar', () => {});
  it.skip('pendente: INT, PRICE, YTM, g MEM e programação (Parte II) — funções ainda não implementadas', () => {});
});
