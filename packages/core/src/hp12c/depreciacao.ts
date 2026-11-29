/** Depreciação: SL (linear), SOYD (soma dos dígitos dos anos) e DB (saldo decrescente). */
import { CEM, D, Dec, ZERO } from './numero';
import { ErroHP } from './erros';

export interface ResultadoDepreciacao {
  /** depreciação do ano j */
  depreciacao: Dec;
  /** valor depreciável restante após o ano j */
  restante: Dec;
}

function validar(vida: Dec, ano: Dec): { N: number; j: number } {
  if (!vida.isInteger() || vida.lte(0) || !ano.isInteger() || ano.lt(1) || ano.gt(vida)) throw new ErroHP(0);
  return { N: vida.toNumber(), j: ano.toNumber() };
}

export function sl(vida: Dec, custo: Dec, residual: Dec, ano: Dec): ResultadoDepreciacao {
  const { N, j } = validar(vida, ano);
  const base = custo.minus(residual);
  const dep = base.div(N);
  return { depreciacao: dep, restante: base.minus(dep.times(j)) };
}

export function soyd(vida: Dec, custo: Dec, residual: Dec, ano: Dec): ResultadoDepreciacao {
  const { N, j } = validar(vida, ano);
  const base = custo.minus(residual);
  const soma = (N * (N + 1)) / 2;
  const dep = (k: number) => base.times(N - k + 1).div(soma);
  let acumulado = ZERO;
  for (let k = 1; k <= j; k++) acumulado = acumulado.plus(dep(k));
  return { depreciacao: dep(j), restante: base.minus(acumulado) };
}

/** `fator` em percentual (200 = saldo duplamente decrescente). */
export function db(vida: Dec, custo: Dec, residual: Dec, fator: Dec, ano: Dec): ResultadoDepreciacao {
  const { N, j } = validar(vida, ano);
  const f = fator.div(CEM).div(N);
  let valor = custo;
  let dep = ZERO;
  for (let k = 1; k <= j; k++) {
    const folga = D.max(valor.minus(residual), ZERO);
    dep = D.min(valor.times(f), folga);
    valor = valor.minus(dep);
  }
  return { depreciacao: dep, restante: valor.minus(residual) };
}
