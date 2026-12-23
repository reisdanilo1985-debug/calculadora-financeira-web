/**
 * Base comum dos cálculos contábeis, de débitos, crédito e renda fixa.
 *
 * Convenções:
 *   - taxas em FRAÇÃO decimal (0.01 = 1%), como na Tesouraria;
 *   - séries mensais em % ao mês, COMO A FONTE PUBLICA (0.82 = 0,82%);
 *   - valores em dinheiro saem arredondados em centavos só no fim da conta.
 */

import Decimal from 'decimal.js';
import { D, diasCorridos } from '../treasury/primitives';

/** Variação ou taxa de um mês, em % (como o SGS publica). `mes` vai de 1 a 12. */
export interface TaxaMensal {
  ano: number;
  mes: number;
  taxa: number;
}

/** Período pedido vai além do que a fonte oficial publicou. */
export class SerieSemDadoError extends Error {
  constructor(serie: string, faltam: string[]) {
    const quais = faltam.length === 1 ? faltam[0] : `${faltam[0]} a ${faltam[faltam.length - 1]}`;
    super(`O Banco Central não tem dado de ${serie} para ${quais}. Ajuste o período.`);
    this.name = 'SerieSemDadoError';
  }
}

/** Arredonda em centavos, meio para cima. */
export const centavos = (x: Decimal.Value): number => D(x).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();

/** Número sequencial do mês: permite somar e comparar meses sem usar datas. */
export const idMes = (ano: number, mes: number): number => ano * 12 + (mes - 1);
export const idMesDe = (d: Date): number => idMes(d.getFullYear(), d.getMonth() + 1);

/** Rótulo mm/aaaa de um mês sequencial. */
export const rotuloMes = (id: number): string => `${String((id % 12) + 1).padStart(2, '0')}/${Math.floor(id / 12)}`;

export const primeiroDia = (id: number): Date => new Date(Math.floor(id / 12), id % 12, 1);

/**
 * Taxas dos meses [de, ate] (sequenciais, inclusive). Mês sem dado oficial é
 * ERRO: nunca vira 0% em silêncio.
 */
export function taxasDosMeses(serie: TaxaMensal[], de: number, ate: number, nomeSerie: string): { id: number; taxa: Decimal }[] {
  const mapa = new Map(serie.map(t => [idMes(t.ano, t.mes), t.taxa]));
  const faltam: number[] = [];
  const out: { id: number; taxa: Decimal }[] = [];
  for (let id = de; id <= ate; id++) {
    const t = mapa.get(id);
    if (t === undefined) faltam.push(id);
    else out.push({ id, taxa: D(t) });
  }
  if (faltam.length) {
    throw new SerieSemDadoError(nomeSerie, faltam.map(rotuloMes));
  }
  return out;
}

export function exigirOrdem(inicio: Date, fim: Date, nomeInicio: string, nomeFim: string): void {
  if (diasCorridos(inicio, fim) < 0) throw new Error(`${nomeFim} deve ser igual ou posterior a ${nomeInicio}.`);
}

export function exigirPositivo(valor: number, nome: string): void {
  if (!(valor > 0)) throw new Error(`${nome} deve ser maior que zero.`);
}

/**
 * Taxa periódica que zera Σ fluxo_t / (1 + i)^t, com t inteiro (0, 1, 2…).
 * Bissecção: exige exatamente uma troca de sinal, para a raiz ser única.
 */
export function taxaPeriodica(fluxos: Decimal.Value[]): Decimal {
  const f = fluxos.map(D);
  const sinais = f.filter(x => !x.isZero()).map(x => (x.gt(0) ? 1 : -1));
  const trocas = sinais.filter((s, i) => i > 0 && s !== sinais[i - 1]).length;
  if (trocas === 0) throw new Error('O fluxo precisa ter entradas e saídas para haver taxa.');
  if (trocas > 1) throw new Error(`O fluxo troca de sinal ${trocas} vezes: pode haver mais de uma taxa. Use o valor presente.`);
  const vp = (i: Decimal): Decimal => {
    // Horner em 1/(1+i): estável e sem potência por parcela.
    const v = D(1).div(i.plus(1));
    return f.reduceRight((acc, x) => acc.mul(v).plus(x), D(0));
  };
  let lo = D('-0.99');
  let hi = D(1);
  let flo = vp(lo);
  while (flo.mul(vp(hi)).gt(0)) {
    hi = hi.mul(4);
    if (hi.gt(1e6)) throw new Error('Não há taxa que feche este fluxo.');
  }
  for (let k = 0; k < 120; k++) {
    const mid = lo.plus(hi).div(2);
    const fm = vp(mid);
    if (fm.isZero() || hi.minus(lo).lt('1e-18')) return mid;
    if (flo.mul(fm).lte(0)) hi = mid;
    else { lo = mid; flo = fm; }
  }
  return lo.plus(hi).div(2);
}
