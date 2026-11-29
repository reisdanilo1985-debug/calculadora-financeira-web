/**
 * Valor do dinheiro no tempo (n, i, PV, PMT, FV) — funções puras.
 *
 * Equação (i = taxa por período em fração, b = 1+i no modo BEG, senão 1):
 *   PV·F + PMT·b·(1 − (1+i)^−N)/i + FV·(1+i)^−N = 0
 * Convenção para n fracionário:
 *  - padrão (flag C desligado, como a 12C): N = parte inteira de n e F = 1 + i·frac(n)
 *    (juros SIMPLES no período fracionário, aplicados ao PV);
 *  - flag C ligado: N = parte inteira de n (anuidade e FV) e F = (1+i)^frac(n)
 *    (juros COMPOSTOS só na fração inicial, aplicada ao PV) — Apêndice D do manual.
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
  const N = n.trunc();
  const frac = n.minus(N);
  const um = UM.plus(i);
  if (um.lte(0)) throw new ErroHP(5);
  const F = composto ? um.pow(frac) : UM.plus(i.times(frac));
  const v = um.pow(N.neg());
  const a = i.isZero() ? N : UM.minus(v).div(i);
  const b = begin ? um : UM;
  return { F, a, v, b };
}

function residuo(p: ParamsTVM, i: Dec): Dec {
  const { F, a, v, b } = fatores(p.n, i, p.begin, p.composto);
  return p.pv.times(F).plus(p.pmt.times(b).times(a)).plus(p.fv.times(v));
}

/** Grade grossa (fração, > −1): extremos inclusive −99,99% e 10.000%. */
const GRADE = (() => {
  const xs = new Set<string>();
  for (const x of ['-0.9999', '-0.999', '-0.995', '-0.99', '-0.98', '-0.95', '-0.9', '-0.85', '-0.8', '-0.75', '-0.7', '-0.6', '-0.5']) xs.add(x);
  // passo 0,25% de −50% a +50% e 2% de 50% a 200%, depois grosso até 10.000%
  for (let k = -200; k <= 200; k++) xs.add(String(k * 0.0025));
  for (let k = 26; k <= 100; k++) xs.add(String(k * 0.02));
  for (const x of ['2.5', '3', '4', '5', '7.5', '10', '15', '20', '30', '50', '75', '100']) xs.add(x);
  return [...xs].map((s) => new D(s)).sort((a, b) => a.cmp(b));
})();

/** Raiz de g(x)=0 por Newton com salvaguarda de bissecção, com [lo,hi] em troca de sinal. */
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
  const tol = new D('1e-35');
  for (let k = 0; k < 400; k++) {
    const fx = g(x);
    if (fx.isZero()) return x;
    if (fx.isNeg()) lo = x;
    else hi = x;
    if (hi.minus(lo).abs().lt(tol)) return x;
    const d = g(x.plus(h)).minus(g(x.minus(h))).div(h.times(2));
    let prox: Dec | null = null;
    if (!d.isZero() && d.isFinite()) {
      const cand = x.minus(fx.div(d));
      const mn = D.min(lo, hi);
      const mx = D.max(lo, hi);
      if (cand.gt(mn) && cand.lt(mx)) prox = cand;
    }
    if (prox === null) prox = lo.plus(hi).div(2);
    if (prox.minus(x).abs().lt(tol)) return prox;
    x = prox;
  }
  // Não convergiu pelo caminho misto: bissecção pura (garante o intervalo) e só então valida.
  for (let k = 0; k < 300 && hi.minus(lo).abs().gte(tol); k++) {
    const m = lo.plus(hi).div(2);
    if (g(m).isNeg()) lo = m;
    else hi = m;
  }
  if (hi.minus(lo).abs().gte(tol)) throw new ErroHP(5);
  return lo.plus(hi).div(2);
}

function avaliar(g: (x: Dec) => Dec, x: Dec): Dec | null {
  try {
    const y = g(x);
    return y.isFinite() ? y : null;
  } catch {
    return null;
  }
}

/**
 * Todas as raízes de g em (−1, 10.000%]: sinal troca entre pontos da grade e, quando g não troca
 * de sinal mas tem um ponto crítico (derivada muda de sinal), o ponto crítico entra como nó extra
 * (duas raízes dentro de um mesmo passo da grade). Ordenadas por |x|.
 */
export function raizesDe(g: (x: Dec) => Dec): Dec[] {
  const h = new D('1e-20');
  const deriv = (x: Dec) => {
    const a = avaliar(g, x.plus(h)), b = avaliar(g, x.minus(h));
    return a && b ? a.minus(b) : null;
  };
  const nos: { x: Dec; y: Dec }[] = [];
  for (const x of GRADE) {
    const y = avaliar(g, x);
    if (y !== null) nos.push({ x, y });
  }
  // nós extras: pontos críticos entre vizinhos sem troca de sinal
  const extras: { x: Dec; y: Dec }[] = [];
  for (let k = 0; k + 1 < nos.length; k++) {
    const A = nos[k], B = nos[k + 1];
    if (A.y.isZero() || B.y.isZero() || A.y.isNeg() !== B.y.isNeg()) continue;
    const dA = deriv(A.x), dB = deriv(B.x);
    if (!dA || !dB || dA.isZero() || dB.isZero() || dA.isNeg() === dB.isNeg()) continue;
    let lo = A.x, hi = B.x;
    const sA = dA.isNeg();
    for (let it = 0; it < 120; it++) {
      const m = lo.plus(hi).div(2);
      const dm = deriv(m);
      if (!dm) break;
      if (dm.isNeg() === sA) lo = m;
      else hi = m;
    }
    const c = lo.plus(hi).div(2);
    const yc = avaliar(g, c);
    if (yc !== null) extras.push({ x: c, y: yc });
  }
  const todos = [...nos, ...extras].sort((a, b) => a.x.cmp(b.x));
  const raizes: Dec[] = [];
  for (let k = 0; k < todos.length; k++) {
    const A = todos[k];
    if (A.y.isZero()) { raizes.push(A.x); continue; }
    const B = todos[k + 1];
    if (B && !B.y.isZero() && A.y.isNeg() !== B.y.isNeg()) {
      try { raizes.push(raizSegura(g, A.x, B.x)); } catch { /* intervalo sem convergência: ignora */ }
    }
  }
  return raizes.sort((a, b) => a.abs().cmp(b.abs()));
}

/** Raiz mais próxima de zero de g(x) (x em fração, > −1), ou null se não houver nenhuma. */
export function raizMaisProximaDeZero(g: (x: Dec) => Dec): Dec | null {
  return raizesDe(g)[0] ?? null;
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
