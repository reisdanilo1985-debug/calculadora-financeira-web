/**
 * Valor do dinheiro no tempo (n, i, PV, PMT, FV) — funções puras.
 *
 * Equação (i = taxa por período em fração, b = 1+i no modo BEG, senão 1):
 *   PV·F + PMT·b·(1 − (1+i)^−N)/i + FV·(1+i)^−N = 0
 * Convenção para n fracionário:
 *  - padrão (flag C desligado, como a 12C): N = parte inteira de n e F = 1 + i·frac(n)
 *    (juros SIMPLES no período fracionário, aplicados ao PV);
 *  - flag C ligado: juros compostos, N = n e F = 1.
 * `i` entra e sai em PERCENTUAL (1 = 1%), como o registrador da calculadora.
 */
import { CEM, D, Dec, UM, ZERO } from './numero';
import { ErroHP } from './erros';

export interface ParamsTVM {
  n: Dec;
  /** em percentual */
  i: Dec;
  pv: Dec;
  pmt: Dec;
  fv: Dec;
  begin: boolean;
  /** flag C: juros compostos também na fração de período */
  composto: boolean;
}
export type VarTVM = 'n' | 'i' | 'pv' | 'pmt' | 'fv';

interface Fatores {
  F: Dec;
  a: Dec;
  v: Dec;
  b: Dec;
}

function fatores(n: Dec, i: Dec, begin: boolean, composto: boolean): Fatores {
  let N = n;
  let F = UM;
  if (!composto) {
    N = n.trunc();
    F = UM.plus(i.times(n.minus(N)));
  }
  const um = UM.plus(i);
  if (um.lte(0)) throw new ErroHP(5);
  const v = um.pow(N.neg());
  const a = i.isZero() ? N : UM.minus(v).div(i);
  const b = begin ? um : UM;
  return { F, a, v, b };
}

function residuo(p: ParamsTVM, i: Dec): Dec {
  const { F, a, v, b } = fatores(p.n, i, p.begin, p.composto);
  return p.pv.times(F).plus(p.pmt.times(b).times(a)).plus(p.fv.times(v));
}

const GRADE = [
  '-0.99', '-0.9', '-0.75', '-0.5', '-0.3', '-0.2', '-0.1', '-0.05', '-0.02', '-0.01', '-0.005',
  '-0.002', '-0.001', '-0.0001', '-0.00001', '0', '0.00001', '0.0001', '0.001', '0.002', '0.005',
  '0.01', '0.02', '0.03', '0.05', '0.075', '0.1', '0.15', '0.2', '0.3', '0.5', '0.75', '1', '2',
  '5', '10', '20', '50', '100',
].map((s) => new D(s));

/**
 * Raiz de g(x)=0 (x em fração) por Newton com salvaguarda de bissecção (rtsafe),
 * dado um intervalo [lo,hi] com troca de sinal.
 */
export function raizSegura(g: (x: Dec) => Dec, lo: Dec, hi: Dec): Dec {
  let flo = g(lo);
  const fhi = g(hi);
  if (flo.isZero()) return lo;
  if (fhi.isZero()) return hi;
  if (flo.isNeg() === fhi.isNeg()) throw new ErroHP(5);
  // Orienta de modo que g(lo) < 0.
  if (flo.gt(0)) [lo, hi, flo] = [hi, lo, fhi];
  let x = lo.plus(hi).div(2);
  const h = new D('1e-20');
  for (let k = 0; k < 200; k++) {
    const fx = g(x);
    if (fx.isZero()) return x;
    if (fx.isNeg()) lo = x;
    else hi = x;
    const d = g(x.plus(h)).minus(g(x.minus(h))).div(h.times(2));
    let prox: Dec | null = null;
    if (!d.isZero() && d.isFinite()) {
      const cand = x.minus(fx.div(d));
      const mn = D.min(lo, hi);
      const mx = D.max(lo, hi);
      if (cand.gt(mn) && cand.lt(mx)) prox = cand;
    }
    if (prox === null) prox = lo.plus(hi).div(2);
    if (prox.minus(x).abs().lt('1e-35')) return prox;
    x = prox;
  }
  return x;
}

/** Procura, em grade, a raiz mais próxima de zero de g(x) (x em fração, > −1). */
export function raizMaisProximaDeZero(g: (x: Dec) => Dec): Dec | null {
  const val = GRADE.map((x) => {
    try {
      const y = g(x);
      return y.isFinite() ? y : null;
    } catch {
      return null;
    }
  });
  let melhor: { lo: Dec; hi: Dec; dist: Dec } | null = null;
  for (let k = 0; k < GRADE.length; k++) {
    const y = val[k];
    if (y === null) continue;
    if (y.isZero()) {
      const dist = GRADE[k].abs();
      if (!melhor || dist.lt(melhor.dist)) melhor = { lo: GRADE[k], hi: GRADE[k], dist };
      continue;
    }
    const z = val[k + 1];
    if (k + 1 < GRADE.length && z !== null && !z.isZero() && y.isNeg() !== z.isNeg()) {
      const dist = D.min(GRADE[k].abs(), GRADE[k + 1].abs());
      if (!melhor || dist.lt(melhor.dist)) melhor = { lo: GRADE[k], hi: GRADE[k + 1], dist };
    }
  }
  if (!melhor) return null;
  if (melhor.lo.eq(melhor.hi)) return melhor.lo;
  return raizSegura(g, melhor.lo, melhor.hi);
}

/** n contínuo (sem arredondar para cima). Usa juros compostos em n. */
export function resolverN(p: ParamsTVM): Dec {
  const i = p.i.div(CEM);
  const um = UM.plus(i);
  if (um.lte(0)) throw new ErroHP(5);
  const b = p.begin ? um : UM;
  let n: Dec;
  if (i.isZero()) {
    if (p.pmt.isZero()) throw new ErroHP(5);
    n = p.pv.plus(p.fv).div(p.pmt).neg();
  } else {
    const P = p.pmt.times(b).div(i);
    const den = p.pv.plus(P);
    if (den.isZero()) throw new ErroHP(5);
    const razao = P.minus(p.fv).div(den);
    if (razao.lte(0)) throw new ErroHP(5);
    n = razao.ln().div(um.ln());
  }
  if (!n.isFinite() || n.isNeg()) throw new ErroHP(5);
  return n;
}

export function resolverI(p: ParamsTVM): Dec {
  if (p.n.isNeg()) throw new ErroHP(5);
  const r = raizMaisProximaDeZero((x) => residuo(p, x));
  if (r === null) throw new ErroHP(5);
  return r.times(CEM);
}

export function resolver(alvo: VarTVM, p: ParamsTVM): Dec {
  if (alvo === 'n') return resolverN(p);
  if (alvo === 'i') return resolverI(p);
  if (p.n.isNeg()) throw new ErroHP(5);
  const i = p.i.div(CEM);
  const { F, a, v, b } = fatores(p.n, i, p.begin, p.composto);
  const anuidade = p.pmt.times(b).times(a);
  let r: Dec;
  if (alvo === 'pv') {
    r = anuidade.plus(p.fv.times(v)).div(F).neg();
  } else if (alvo === 'fv') {
    if (v.isZero()) throw new ErroHP(5);
    r = p.pv.times(F).plus(anuidade).div(v).neg();
  } else {
    const d = b.times(a);
    if (d.isZero()) throw new ErroHP(5);
    r = p.pv.times(F).plus(p.fv.times(v)).div(d).neg();
  }
  if (!r.isFinite()) throw new ErroHP(5);
  return r.isZero() ? ZERO : r;
}
