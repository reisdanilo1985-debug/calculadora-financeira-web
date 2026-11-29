/**
 * Depreciação: SL (linear), SOYD (soma dos dígitos dos anos) e DB (saldo decrescente).
 * Fórmulas do Apêndice D (pp. 195–196); cálculos em forma fechada (sem laço sobre os anos: n pode chegar a 10^10).
 */
import { CEM, D, Dec, UM, ZERO } from './numero';
import { ErroHP } from './erros';

export interface ResultadoDepreciacao {
  /** depreciação do ano j */
  depreciacao: Dec;
  /** valor depreciável restante após o ano j */
  restante: Dec;
}

/**
 * Apêndice C (p. 188): n ≤ 0 (SL) e n > 10^10 (SOYD) → Error 5; DB com x ≤ 0 ou não inteiro → Error 5.
 * A vida pode ser fracionária (as fórmulas da p. 195 admitem V não inteiro); o ano j é inteiro de 1 até ⌈V⌉.
 */
function validar(vida: Dec, ano: Dec, dbAno = false): { V: Dec; j: Dec } {
  if (vida.lte(0) || vida.gt('1e10')) throw new ErroHP(5);
  if (dbAno && (ano.lte(0) || !ano.isInteger())) throw new ErroHP(5);
  if (!ano.isInteger() || ano.lt(1) || ano.gt(vida.ceil())) throw new ErroHP(0);
  return { V: vida, j: ano };
}

/** DPNj = (VCL − SUC)/V; restante = base − j·DPN, sem passar de 0 quando o último ano é fracionário. */
export function sl(vida: Dec, custo: Dec, residual: Dec, ano: Dec): ResultadoDepreciacao {
  const { V, j } = validar(vida, ano);
  const base = custo.minus(residual);
  const dep = base.div(V);
  return { depreciacao: dep, restante: base.minus(dep.times(j)) };
}

/** SOYD_V = (W+1)(W+2F)/2 (W = parte inteira, F = fração de V); DPNj = (V − j + 1)/SOYD_V × (VCL − SUC). */
export function soyd(vida: Dec, custo: Dec, residual: Dec, ano: Dec): ResultadoDepreciacao {
  const { V, j } = validar(vida, ano);
  const base = custo.minus(residual);
  const W = V.trunc();
  const F = V.minus(W);
  const soma = W.plus(1).times(W.plus(F.times(2))).div(2);
  const dep = base.times(V.minus(j).plus(1)).div(soma);
  // Σ_{k=1..j} (V − k + 1) = j(V + 1) − j(j + 1)/2
  const somaAnos = j.times(V.plus(1)).minus(j.times(j.plus(1)).div(2));
  return { depreciacao: dep, restante: base.minus(base.times(somaAnos).div(soma)) };
}

/** `fator` em percentual (200 = saldo duplamente decrescente). DPNj = VCRj−1 × FAT/(100 V), limitada ao valor depreciável. */
export function db(vida: Dec, custo: Dec, residual: Dec, fator: Dec, ano: Dec): ResultadoDepreciacao {
  const { V, j } = validar(vida, ano, true);
  const f = fator.div(CEM).div(V);
  const valorApos = (k: Dec): Dec => {
    if (custo.lte(residual)) return custo; // sem folga: nada a depreciar
    if (f.gte(UM)) return k.isZero() ? custo : residual; // depreciaria tudo já no 1º ano
    const v = custo.times(UM.minus(f).pow(k));
    return v.gt(residual) ? v : residual;
  };
  const anterior = valorApos(j.minus(1));
  const valor = valorApos(j);
  return { depreciacao: D.max(anterior.minus(valor), ZERO), restante: valor.minus(residual) };
}
