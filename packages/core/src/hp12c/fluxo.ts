/** Fluxo de caixa: NPV e IRR (funções puras). Máximo de 20 fluxos (CF0..CF19), Nj de 1 a 99. */
import { CEM, D, Dec, UM, ZERO } from './numero';
import { ErroHP } from './erros';
import { raizMaisProximaDeZero } from './tvm';

export interface Fluxo {
  valor: Dec;
  vezes: number;
}
export const MAX_FLUXOS = 20;
export const MAX_NJ = 99;

/** Σ valor·v^t, com v = 1/(1+r); grupos repetidos em forma fechada. */
function valorPresente(fluxos: Fluxo[], r: Dec): Dec {
  const um = UM.plus(r);
  if (um.lte(0)) throw new ErroHP(7);
  const v = UM.div(um);
  let total = ZERO;
  let t = 0;
  for (const f of fluxos) {
    const m = f.vezes;
    const soma = r.isZero() ? new D(m) : UM.minus(v.pow(m)).div(UM.minus(v));
    total = total.plus(f.valor.times(v.pow(t)).times(soma));
    t += m;
  }
  return total;
}

/** NPV com taxa em percentual por período. */
export function npv(fluxos: Fluxo[], taxaPercentual: Dec): Dec {
  if (fluxos.length === 0) throw new ErroHP(3);
  const um = UM.plus(taxaPercentual.div(CEM));
  if (um.lte(0)) throw new ErroHP(5);
  return valorPresente(fluxos, taxaPercentual.div(CEM));
}

/** IRR em percentual por período; raiz mais próxima de 0 entre −99% e 10.000%. */
export function irr(fluxos: Fluxo[]): Dec {
  if (fluxos.length === 0) throw new ErroHP(3);
  const temPos = fluxos.some((f) => f.valor.gt(0));
  const temNeg = fluxos.some((f) => f.valor.lt(0));
  if (!temPos || !temNeg) throw new ErroHP(7);
  const r = raizMaisProximaDeZero((x) => valorPresente(fluxos, x));
  if (r === null) throw new ErroHP(7);
  return r.times(CEM);
}

/** Total de períodos (soma de Nj). */
export function totalPeriodos(fluxos: Fluxo[]): number {
  return fluxos.reduce((s, f) => s + f.vezes, 0);
}
