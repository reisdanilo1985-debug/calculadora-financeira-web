/**
 * Crédito: financiamento com quatro incógnitas, depósitos regulares e CET.
 */

import Decimal from 'decimal.js';
import { D, FluxoDatado, equivalente, pmt, xirr } from '../treasury/primitives';
import { daysInMonth } from '../utils/businessDays';
import { centavos, exigirOrdem, exigirPositivo, taxaPeriodica } from './comum';

const MAX_PARCELAS = 1200;

function exigirPrazo(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > MAX_PARCELAS) throw new Error(`O prazo deve ser um número inteiro de 1 a ${MAX_PARCELAS}.`);
}

function exigirTaxa(i: number): void {
  if (!(i >= 0)) throw new Error('A taxa não pode ser negativa.');
}

// ─────────────────── Financiamento com prestações fixas (acha qualquer termo) ───────────────────

export type IncognitaFinanciamento = 'parcela' | 'taxa' | 'prazo' | 'valor';

export interface FinanciamentoInput {
  acharTermo: IncognitaFinanciamento;
  /** Valor financiado. */
  valor?: number;
  /** Prestação mensal, paga no fim de cada mês. */
  parcela?: number;
  /** Taxa mensal (fração). */
  taxa?: number;
  /** Número de meses. */
  prazo?: number;
}

const falta = (nome: string): never => { throw new Error(`Informe ${nome}.`); };

/** PV = PMT × (1 − (1 + i)^−n) ÷ i, resolvida para o termo pedido (Calculadora do Cidadão). */
export function financiamento(input: FinanciamentoInput) {
  const { acharTermo } = input;
  let { valor, parcela, taxa, prazo } = input;
  let prazoExato: number | undefined;
  if (acharTermo !== 'valor') exigirPositivo(valor ?? falta('o valor financiado'), 'O valor financiado');
  if (acharTermo !== 'parcela') exigirPositivo(parcela ?? falta('a parcela'), 'A parcela');
  if (acharTermo !== 'taxa') exigirTaxa(taxa ?? falta('a taxa'));
  if (acharTermo !== 'prazo') exigirPrazo(prazo ?? falta('o prazo'));

  if (acharTermo === 'parcela') parcela = pmt(taxa!, prazo!, valor!);
  if (acharTermo === 'valor') {
    valor = (taxa === 0
      ? D(parcela!).mul(prazo!)
      : D(parcela!).mul(D(1).minus(D(1).plus(taxa!).pow(-prazo!))).div(taxa!)).toNumber();
  }
  if (acharTermo === 'taxa') {
    if (D(parcela!).mul(prazo!).lt(valor!)) throw new Error('As parcelas somam menos que o valor financiado: a taxa seria negativa.');
    taxa = D(parcela!).mul(prazo!).eq(valor!) ? 0 : taxaPeriodica([valor!, ...Array(prazo!).fill(-parcela!)]).toNumber();
  }
  if (acharTermo === 'prazo') {
    if (D(valor!).mul(taxa!).gte(parcela!)) throw new Error('A parcela não cobre nem os juros do primeiro mês: a dívida nunca termina.');
    const n = taxa === 0
      ? D(valor!).div(parcela!)
      : D(1).minus(D(valor!).mul(taxa!).div(parcela!)).ln().neg().div(D(1).plus(taxa!).ln());
    prazoExato = n.toNumber();
    prazo = n.toDecimalPlaces(8).ceil().toNumber();
    exigirPrazo(prazo);
  }
  const totalPago = D(centavos(parcela!)).mul(prazoExato ?? prazo!);
  return {
    valor: centavos(valor!),
    parcela: centavos(parcela!),
    taxaMensal: taxa!,
    taxaAnual: equivalente(taxa!, 12),
    prazo: prazo!,
    ...(prazoExato !== undefined && Math.abs(prazoExato - prazo!) > 1e-6 ? { prazoExato } : {}),
    totalPago: centavos(totalPago),
    totalJuros: centavos(totalPago.minus(centavos(valor!))),
  };
}

// ─────────────────── Aplicação com depósitos regulares ───────────────────

export type IncognitaDepositos = 'final' | 'deposito' | 'taxa' | 'prazo';

export interface DepositosInput {
  acharTermo: IncognitaDepositos;
  /** Depósito mensal, feito no INÍCIO de cada mês. */
  deposito?: number;
  taxa?: number;
  prazo?: number;
  valorFinal?: number;
}

/** FV = PMT × ((1 + i)^n − 1) ÷ i × (1 + i), resolvida para o termo pedido (Calculadora do Cidadão). */
export function depositosRegulares(input: DepositosInput) {
  const { acharTermo } = input;
  let { deposito, taxa, prazo, valorFinal } = input;
  let prazoExato: number | undefined;
  if (acharTermo !== 'deposito') exigirPositivo(deposito ?? falta('o depósito mensal'), 'O depósito mensal');
  if (acharTermo !== 'taxa') exigirTaxa(taxa ?? falta('a taxa'));
  if (acharTermo !== 'prazo') exigirPrazo(prazo ?? falta('o prazo'));
  if (acharTermo !== 'final') exigirPositivo(valorFinal ?? falta('o valor final'), 'O valor final');

  const fatorAcumulado = (i: number, n: number): Decimal =>
    i === 0 ? D(n) : D(1).plus(i).pow(n).minus(1).div(i).mul(D(1).plus(i));

  if (acharTermo === 'final') valorFinal = fatorAcumulado(taxa!, prazo!).mul(deposito!).toNumber();
  if (acharTermo === 'deposito') deposito = D(valorFinal!).div(fatorAcumulado(taxa!, prazo!)).toNumber();
  if (acharTermo === 'taxa') {
    const soma = D(deposito!).mul(prazo!);
    if (soma.gt(valorFinal!)) throw new Error('Os depósitos já somam mais que o valor final: a taxa seria negativa.');
    taxa = soma.eq(valorFinal!) ? 0 : taxaPeriodica([...Array(prazo!).fill(-deposito!), valorFinal!]).toNumber();
  }
  if (acharTermo === 'prazo') {
    const n = taxa === 0
      ? D(valorFinal!).div(deposito!)
      : D(valorFinal!).mul(taxa!).div(D(deposito!).mul(D(1).plus(taxa!))).plus(1).ln().div(D(1).plus(taxa!).ln());
    prazoExato = n.toNumber();
    prazo = n.toDecimalPlaces(8).ceil().toNumber();
    exigirPrazo(prazo);
  }
  const totalDepositado = centavos(D(centavos(deposito!)).mul(prazoExato ?? prazo!));
  return {
    valorFinal: centavos(valorFinal!),
    deposito: centavos(deposito!),
    taxaMensal: taxa!,
    taxaAnual: equivalente(taxa!, 12),
    prazo: prazo!,
    ...(prazoExato !== undefined && Math.abs(prazoExato - prazo!) > 1e-6 ? { prazoExato } : {}),
    totalDepositado,
    rendimento: centavos(D(centavos(valorFinal!)).minus(totalDepositado)),
  };
}

// ─────────────────── Custo Efetivo Total ───────────────────

export interface CetInput {
  /** Valor do empréstimo no contrato. */
  valor: number;
  dataLiberacao: Date;
  dataPrimeiraParcela: Date;
  prazo: number;
  /** Prestação; ausente: Price pela taxa mensal. */
  parcela?: number;
  /** Taxa mensal do contrato (fração), usada se a prestação não for informada. */
  taxa?: number;
  /** Custos descontados na liberação: tarifas, IOF e seguros pagos à vista. */
  tarifas?: number;
  iof?: number;
  seguros?: number;
  /** Seguro ou tarifa cobrados em cada parcela. */
  custoMensal?: number;
}

/** Mesmo dia do mês, k meses depois; mês mais curto usa o último dia. */
function somarMeses(d: Date, k: number): Date {
  const alvo = new Date(d.getFullYear(), d.getMonth() + k, 1);
  return new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(d.getDate(), daysInMonth(alvo)));
}

/**
 * CET (Resolução CMN 4.881/2020; mesma fórmula da 3.517/2007):
 * FC0 = Σ FCj ÷ (1 + CET)^((dj − d0)/365), com FC0 líquido dos custos pagos na liberação.
 */
export function cet(input: CetInput) {
  const { valor, dataLiberacao, dataPrimeiraParcela, prazo } = input;
  exigirPositivo(valor, 'O valor do empréstimo');
  exigirPrazo(prazo);
  exigirOrdem(dataLiberacao, dataPrimeiraParcela, 'a liberação', 'A primeira parcela');
  if (dataLiberacao.getTime() === dataPrimeiraParcela.getTime()) throw new Error('A primeira parcela deve ser depois da liberação.');
  const parcela = input.parcela ?? centavos(pmt(input.taxa ?? falta('a parcela ou a taxa mensal'), prazo, valor));
  exigirPositivo(parcela, 'A parcela');
  const custosIniciais = D(input.tarifas ?? 0).plus(input.iof ?? 0).plus(input.seguros ?? 0);
  const liberado = D(valor).minus(custosIniciais);
  if (liberado.lte(0)) throw new Error('Os custos descontados consomem todo o valor do empréstimo.');
  const parcelaTotal = D(parcela).plus(input.custoMensal ?? 0);

  const fluxos: FluxoDatado[] = [{ date: dataLiberacao, amount: liberado.toNumber() }];
  for (let k = 0; k < prazo; k++) fluxos.push({ date: somarMeses(dataPrimeiraParcela, k), amount: parcelaTotal.neg().toNumber() });
  const cetAnual = xirr(fluxos, 0.3);
  const semCustos = [valor, ...Array(prazo).fill(-parcela)];
  const taxaContrato = D(parcela).mul(prazo).gt(valor) ? taxaPeriodica(semCustos).toNumber() : 0;
  const totalPago = parcelaTotal.mul(prazo);
  return {
    cetAnual,
    cetMensal: equivalente(cetAnual, 1 / 12),
    taxaContratoMensal: taxaContrato,
    taxaContratoAnual: equivalente(taxaContrato, 12),
    valorLiberado: centavos(liberado),
    parcela: centavos(parcela),
    parcelaComCustos: centavos(parcelaTotal),
    totalPago: centavos(totalPago),
    custoTotal: centavos(totalPago.minus(liberado)),
    fluxos: fluxos.map(f => ({ data: f.date, valor: f.amount })),
  };
}
