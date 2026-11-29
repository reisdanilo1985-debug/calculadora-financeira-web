/**
 * Estatística a partir dos registradores de somatório (R1..R6):
 * R1=n, R2=Σx, R3=Σx², R4=Σy, R5=Σy², R6=Σxy.
 */
import { D, Dec } from './numero';
import { ErroHP } from './erros';

export type Somas = [Dec, Dec, Dec, Dec, Dec, Dec]; // n, Σx, Σx², Σy, Σy², Σxy

export function media(s: Somas): { x: Dec; y: Dec } {
  if (s[0].isZero()) throw new ErroHP(2);
  return { x: s[1].div(s[0]), y: s[3].div(s[0]) };
}

export function desvioAmostral(s: Somas): { x: Dec; y: Dec } {
  const n = s[0];
  if (n.lt(2)) throw new ErroHP(2);
  const sd = (sum: Dec, sq: Dec) => {
    const v = sq.minus(sum.times(sum).div(n)).div(n.minus(1));
    // Apêndice C (p. 187): nΣx² − (Σx)² < 0 → Error 2. Resíduos de arredondamento dos registradores (10 dígitos)
    // em dados constantes não contam: só a variância negativa além do ruído (1e-9 relativo a Σx²) é erro.
    if (v.isNeg()) {
      if (v.abs().gt(sq.abs().times('1e-9'))) throw new ErroHP(2);
      return new D(0);
    }
    return v.sqrt();
  };
  return { x: sd(s[1], s[2]), y: sd(s[3], s[4]) };
}

/** Regressão linear y = A + B·x; devolve ŷ(x) e o coeficiente de correlação r. */
export function regressao(s: Somas, x: Dec): { yEst: Dec; r: Dec } {
  const [n, sx, sxx, sy, syy, sxy] = s;
  if (n.lt(2)) throw new ErroHP(2);
  const dx = n.times(sxx).minus(sx.times(sx));
  const dy = n.times(syy).minus(sy.times(sy));
  if (dx.lte(0)) throw new ErroHP(2);
  const num = n.times(sxy).minus(sx.times(sy));
  const B = num.div(dx);
  const A = sy.minus(B.times(sx)).div(n);
  if (dy.lte(0)) throw new ErroHP(2);
  return { yEst: A.plus(B.times(x)), r: num.div(dx.times(dy).sqrt()) };
}

/** x̂ estimado a partir de y (x̂ = (y − A)/B) e o coeficiente de correlação r. */
export function regressaoX(s: Somas, y: Dec): { xEst: Dec; r: Dec } {
  const [n, sx, sxx, sy, syy, sxy] = s;
  if (n.lt(2)) throw new ErroHP(2);
  const dx = n.times(sxx).minus(sx.times(sx));
  const dy = n.times(syy).minus(sy.times(sy));
  if (dy.lte(0)) throw new ErroHP(2);
  if (dx.lte(0)) throw new ErroHP(2);
  const num = n.times(sxy).minus(sx.times(sy));
  const B = num.div(dx);
  if (B.isZero()) throw new ErroHP(2);
  const A = sy.minus(B.times(sx)).div(n);
  return { xEst: y.minus(A).div(B), r: num.div(dx.times(dy).sqrt()) };
}

/** Média ponderada x̄w = Σxy / Σx (valor em Y, peso em X; pp. 85–86 e Apêndice C: Error 2 se Σx = 0). */
export function mediaPonderada(s: Somas): Dec {
  if (s[1].isZero()) throw new ErroHP(2);
  return s[5].div(s[1]);
}
