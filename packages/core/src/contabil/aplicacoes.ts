/**
 * Aplicações: poupança, renda fixa líquida de impostos, NTN-B e LFT em reais.
 */

import Decimal from 'decimal.js';
import { D, diasCorridos, diasUteis, pctCdiB3 } from '../treasury/primitives';
import { MissingIndexDataError } from '../models/errors';
import { centavos, exigirOrdem, exigirPositivo } from './comum';

// ─────────────────── Poupança ───────────────────

/** Rentabilidade do mês que começa em `data`, em % (SGS 195: depósitos a partir de 04/05/2012). */
export interface RendimentoPoupanca {
  data: Date;
  taxa: number;
}

export interface PoupancaInput {
  valor: number;
  deposito: Date;
  resgate: Date;
  rendimentos: RendimentoPoupanca[];
}

/** Depósitos a partir desta data seguem a regra nova (Lei 12.703/2012). */
export const INICIO_POUPANCA_NOVA = new Date(2012, 4, 4);

/** Datas de aniversário: depósito nos dias 29, 30 e 31 rende a partir do dia 1º seguinte. */
export function aniversariosPoupanca(deposito: Date, resgate: Date): Date[] {
  const base = deposito.getDate() >= 29
    ? new Date(deposito.getFullYear(), deposito.getMonth() + 1, 1)
    : new Date(deposito.getFullYear(), deposito.getMonth(), deposito.getDate());
  const out: Date[] = [];
  for (let k = 0; ; k++) {
    const fim = new Date(base.getFullYear(), base.getMonth() + k + 1, base.getDate());
    if (fim > resgate) break;
    out.push(new Date(base.getFullYear(), base.getMonth() + k, base.getDate()));
  }
  return out;
}

/** Só meses completos rendem; o rendimento de cada mês é o publicado para o aniversário. */
export function poupanca(input: PoupancaInput) {
  const { valor, deposito, resgate, rendimentos } = input;
  exigirPositivo(valor, 'O valor');
  exigirOrdem(deposito, resgate, 'o depósito', 'O resgate');
  if (deposito < INICIO_POUPANCA_NOVA) throw new Error('Este cálculo cobre depósitos a partir de 04/05/2012 (regra atual da poupança).');
  const chave = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const mapa = new Map(rendimentos.map(r => [chave(r.data), r.taxa]));
  const datas = aniversariosPoupanca(deposito, resgate);
  const faltam = datas.filter(d => !mapa.has(chave(d)));
  if (faltam.length) throw new MissingIndexDataError('poupança', [{ inicio: faltam[0], fim: faltam[faltam.length - 1] }], true);

  let fator = D(1);
  const composicao = datas.map(d => {
    const taxa = D(mapa.get(chave(d))!).div(100);
    fator = fator.mul(taxa.plus(1));
    return { aniversario: d, taxa: taxa.toNumber(), saldo: centavos(fator.mul(valor)) };
  });
  const valorFinal = centavos(fator.mul(valor));
  return {
    valorAplicado: centavos(valor),
    valorFinal,
    rendimento: centavos(D(valorFinal).minus(centavos(valor))),
    rendimentoPercentual: fator.minus(1).toNumber(),
    mesesCompletos: datas.length,
    composicao,
  };
}

// ─────────────────── Renda fixa líquida ───────────────────

/** IOF sobre o rendimento, em %, do 1º ao 30º dia (Decreto 6.306/2007, anexo). */
export const TABELA_IOF = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3, 0];

export function aliquotaIof(dias: number): number {
  return dias < 1 ? 0 : dias >= 30 ? 0 : TABELA_IOF[dias - 1] / 100;
}

/** IR regressivo por dias corridos (Lei 11.033/2004, art. 1º). */
export function aliquotaIrRendaFixa(dias: number): number {
  return dias <= 180 ? 0.225 : dias <= 360 ? 0.2 : dias <= 720 ? 0.175 : 0.15;
}

export interface RendaFixaLiquidaInput {
  valor: number;
  aplicacao: Date;
  resgate: Date;
  /** Taxa bruta anual, base 252 (fração). */
  taxaBrutaAa: number;
  /** CDI anual (fração): expressa o resultado em % do CDI. */
  cdiAa?: number;
  /** Taxa anual de uma LCI/LCA para comparar (fração). */
  taxaIsentaAa?: number;
}

export function rendaFixaLiquida(input: RendaFixaLiquidaInput) {
  const { valor, aplicacao, resgate, taxaBrutaAa, cdiAa, taxaIsentaAa } = input;
  exigirPositivo(valor, 'O valor');
  exigirOrdem(aplicacao, resgate, 'a aplicação', 'O resgate');
  const dc = diasCorridos(aplicacao, resgate);
  const du = diasUteis(aplicacao, resgate);
  if (du < 1) throw new Error('O prazo precisa ter ao menos um dia útil.');
  if (!(taxaBrutaAa > -1)) throw new Error('A taxa deve ser maior que −100%.');

  const expoente = D(du).div(252);
  const bruto = D(valor).mul(D(1).plus(taxaBrutaAa).pow(expoente));
  const rendimento = Decimal.max(bruto.minus(valor), 0);
  const aliqIof = aliquotaIof(dc);
  const aliqIr = aliquotaIrRendaFixa(dc);
  const iof = centavos(rendimento.mul(aliqIof));
  const ir = centavos(rendimento.minus(iof).mul(aliqIr));
  const liquido = D(centavos(bruto)).minus(iof).minus(ir);
  const anual = (vf: Decimal.Value) => D(vf).div(valor).pow(D(252).div(du)).minus(1);
  const taxaLiquida = anual(liquido);
  // Taxa bruta que, depois do imposto, empata com a isenta: rendimento ÷ (1 − IOF) ÷ (1 − IR).
  const brutaEquivalente = taxaIsentaAa === undefined ? undefined
    : D(1).plus(D(1).plus(taxaIsentaAa).pow(expoente).minus(1).div(D(1).minus(aliqIof).mul(D(1).minus(aliqIr)))).pow(D(252).div(du)).minus(1);
  const comCdi = cdiAa !== undefined && cdiAa > 0;
  return {
    valorAplicado: centavos(valor),
    valorBruto: centavos(bruto),
    iof,
    ir,
    valorLiquido: centavos(liquido),
    rendimentoLiquido: centavos(liquido.minus(valor)),
    aliquotaIof: aliqIof,
    aliquotaIr: aliqIr,
    taxaLiquidaAa: taxaLiquida.toNumber(),
    ...(comCdi ? { pctCdiBruto: pctCdiB3(taxaBrutaAa, cdiAa!).toNumber(), pctCdiLiquido: pctCdiB3(taxaLiquida, cdiAa!).toNumber() } : {}),
    ...(taxaIsentaAa !== undefined ? {
      valorIsento: centavos(D(valor).mul(D(1).plus(taxaIsentaAa).pow(expoente))),
      taxaBrutaEquivalenteAa: brutaEquivalente!.toNumber(),
      melhor: liquido.gt(D(valor).mul(D(1).plus(taxaIsentaAa).pow(expoente))) ? 'tributada' : 'isenta',
    } : {}),
    diasCorridos: dc,
    diasUteis: du,
  };
}

// ─────────────────── NTN-B e LFT em reais ───────────────────

const truncar = (x: Decimal, casas: number): Decimal => x.toDecimalPlaces(casas, Decimal.ROUND_DOWN);

/** Cupom semestral da NTN-B: (1,06)^½ − 1, em base 100 com 6 casas. */
export const CUPOM_NTNB = D(100).mul(D(1.06).sqrt().minus(1)).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);

/** Datas de cupom depois da liquidação, de seis em seis meses contados do vencimento. */
export function cuponsNtnb(liquidacao: Date, vencimento: Date): Date[] {
  const out: Date[] = [];
  for (let k = 0; ; k++) {
    const d = new Date(vencimento.getFullYear(), vencimento.getMonth() - 6 * k, vencimento.getDate());
    if (d <= liquidacao) break;
    out.unshift(d);
  }
  return out;
}

export interface TituloVnaInput {
  tipo: 'NTNB' | 'NTNB-PRINCIPAL' | 'LFT';
  liquidacao: Date;
  vencimento: Date;
  /** Taxa a.a. base 252 (fração). Na LFT, o ágio ou deságio sobre a Selic. */
  taxaAa: number;
  /** VNA na data de liquidação, em reais. */
  vna: number;
  quantidade?: number;
}

/**
 * Preço = VNA × cotação (Tesouro Nacional, Metodologia de Cálculo dos Títulos
 * Públicos): valor presente com 10 casas, cotação truncada em 4 e preço em 6.
 */
export function tituloVna(input: TituloVnaInput) {
  const { tipo, liquidacao, vencimento, taxaAa, vna } = input;
  const quantidade = input.quantidade ?? 1;
  exigirPositivo(vna, 'O VNA');
  exigirPositivo(quantidade, 'A quantidade');
  if (vencimento <= liquidacao) throw new Error('O vencimento deve ser depois da liquidação.');
  if (!(taxaAa > -1)) throw new Error('A taxa deve ser maior que −100%.');
  const comCupom = tipo === 'NTNB';
  const datas = comCupom ? cuponsNtnb(liquidacao, vencimento) : [vencimento];
  const fluxos = datas.map((data, k) => {
    const du = diasUteis(liquidacao, data);
    const fluxo = (comCupom ? CUPOM_NTNB : D(0)).plus(k === datas.length - 1 ? 100 : 0);
    const vp = fluxo.div(D(1).plus(taxaAa).pow(D(du).div(252))).toDecimalPlaces(10, Decimal.ROUND_HALF_UP);
    return { data, diasUteis: du, fluxo, vp };
  });
  const cotacao = truncar(fluxos.reduce((s, f) => s.plus(f.vp), D(0)), 4);
  const preco = truncar(cotacao.div(100).mul(vna), 6);
  return {
    preco: preco.toNumber(),
    cotacao: cotacao.div(100).toNumber(),
    financeiro: truncar(preco.mul(quantidade), 2).toNumber(),
    ...(comCupom ? { cupomSemestral: truncar(CUPOM_NTNB.div(100).mul(vna), 6).toNumber() } : {}),
    diasUteisVencimento: fluxos[fluxos.length - 1].diasUteis,
    ...(comCupom ? { fluxos: fluxos.map(f => ({ data: f.data, diasUteis: f.diasUteis, fluxoBase100: f.fluxo.toNumber(), valorPresente: f.vp.toNumber() })) } : {}),
  };
}
