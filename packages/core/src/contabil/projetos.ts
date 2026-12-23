/**
 * Análise de projeto com fluxos periódicos: VPL, TIR, TIR modificada, payback e
 * índice de lucratividade.
 */

import Decimal from 'decimal.js';
import { D } from '../treasury/primitives';
import { centavos, exigirPositivo, taxaPeriodica } from './comum';

export interface ProjetoInput {
  /** Investimento inicial, positivo. */
  investimento: number;
  /** Fluxo de cada período, em ordem; saída é negativa. */
  fluxos: number[];
  /** Taxa mínima de atratividade por período (fração). */
  taxaMinima: number;
  /** Taxas da TIR modificada; ausentes: a taxa mínima. */
  taxaFinanciamento?: number;
  taxaReinvestimento?: number;
}

/** TIR modificada (MTIR do Excel): saídas trazidas pela taxa de financiamento, entradas levadas pela de reinvestimento. */
export function tirModificada(fluxos: number[], financiamento: number, reinvestimento: number): number {
  const n = fluxos.length - 1;
  let vpSaidas = D(0);
  let vfEntradas = D(0);
  fluxos.forEach((f, t) => {
    if (f < 0) vpSaidas = vpSaidas.minus(D(f).div(D(1).plus(financiamento).pow(t)));
    else vfEntradas = vfEntradas.plus(D(f).mul(D(1).plus(reinvestimento).pow(n - t)));
  });
  if (n < 1 || vpSaidas.lte(0) || vfEntradas.lte(0)) throw new Error('A TIR modificada precisa de ao menos uma saída e uma entrada.');
  return vfEntradas.div(vpSaidas).pow(D(1).div(n)).minus(1).toNumber();
}

/** Período em que o acumulado cruza zero e não volta a ficar negativo, com interpolação linear. */
function payback(valores: Decimal[]): number | undefined {
  let acumulado = D(0);
  let resposta: number | undefined;
  valores.forEach((v, t) => {
    const antes = acumulado;
    acumulado = acumulado.plus(v);
    if (antes.lt(0) && acumulado.gte(0)) resposta = D(t - 1).plus(antes.neg().div(v)).toNumber();
    if (acumulado.lt(0)) resposta = undefined;
  });
  return resposta;
}

export function projeto(input: ProjetoInput) {
  const { investimento, fluxos, taxaMinima } = input;
  exigirPositivo(investimento, 'O investimento');
  if (!fluxos.length || fluxos.length > 600) throw new Error('Informe de 1 a 600 fluxos.');
  if (!(taxaMinima > -1)) throw new Error('A taxa mínima deve ser maior que −100%.');
  const todos = [-investimento, ...fluxos];
  const descontados = todos.map((f, t) => D(f).div(D(1).plus(taxaMinima).pow(t)));
  const vpl = descontados.reduce((s, x) => s.plus(x), D(0));
  const vpFluxos = vpl.plus(investimento);
  let tir: number | undefined;
  let avisoTir: string | undefined;
  try {
    tir = taxaPeriodica(todos).toNumber();
  } catch (e) {
    avisoTir = (e as Error).message;
  }
  const paybackSimples = payback(todos.map(f => D(f)));
  const paybackDescontado = payback(descontados);
  let acum = D(0);
  let acumDesc = D(0);
  return {
    vpl: centavos(vpl),
    ...(tir !== undefined ? { tir } : {}),
    tirModificada: tirModificada(todos, input.taxaFinanciamento ?? taxaMinima, input.taxaReinvestimento ?? taxaMinima),
    indiceLucratividade: vpFluxos.div(investimento).toNumber(),
    ...(paybackSimples !== undefined ? { paybackSimples } : {}),
    ...(paybackDescontado !== undefined ? { paybackDescontado } : {}),
    ...(avisoTir ? { avisoTir } : {}),
    tabela: todos.map((f, t) => {
      acum = acum.plus(f);
      acumDesc = acumDesc.plus(descontados[t]);
      return { periodo: t, fluxo: centavos(f), acumulado: centavos(acum), valorPresente: centavos(descontados[t]), acumuladoDescontado: centavos(acumDesc) };
    }),
  };
}
