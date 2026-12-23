/**
 * Contábil: custo amortizado (CPC 48) e arrendamento do arrendatário (CPC 06).
 */

import Decimal from 'decimal.js';
import { D, equivalente, pmt } from '../treasury/primitives';
import { centavos, exigirPositivo, taxaPeriodica } from './comum';

const MAX_PERIODOS = 1200;

function exigirPeriodos(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > MAX_PERIODOS) throw new Error(`O número de períodos deve ser inteiro, de 1 a ${MAX_PERIODOS}.`);
}

/** Taxa do período a partir da anual efetiva. */
const taxaDoPeriodo = (anual: number, porAno: number): Decimal => D(1).plus(anual).pow(D(1).div(porAno)).minus(1);

// ─────────────────── Custo amortizado ───────────────────

/** Tabela do método da taxa efetiva: despesa = saldo × taxa; saldo cai pelo que foi pago. */
export function tabelaCustoAmortizado(valorInicial: Decimal.Value, pagamentos: Decimal.Value[]) {
  const taxa = taxaPeriodica([valorInicial, ...pagamentos.map(p => D(p).neg())]);
  let saldo = D(valorInicial);
  const linhas = pagamentos.map((p, k) => {
    const saldoInicial = saldo;
    const despesa = saldo.mul(taxa);
    saldo = saldo.plus(despesa).minus(p);
    if (k === pagamentos.length - 1) saldo = D(0); // resíduo da raiz numérica
    return { saldoInicial, despesa, pagamento: D(p), saldoFinal: saldo };
  });
  return { taxa, linhas };
}

export interface CustoAmortizadoInput {
  /** Principal contratado. */
  principal: number;
  /** Custos de captação incrementais (comissões, advogados, registro). */
  custosTransacao: number;
  /** Taxa contratual anual efetiva (fração). */
  taxaContratualAa: number;
  periodos: number;
  /** Períodos por ano: 12 mensal, 4 trimestral, 2 semestral, 1 anual. */
  porAno: number;
  sistema: 'bullet' | 'price' | 'sac';
}

/** Dívida pelo custo amortizado (CPC 48, B5.4.1): custos de captação entram na taxa efetiva. */
export function custoAmortizado(input: CustoAmortizadoInput) {
  const { principal, custosTransacao, taxaContratualAa, periodos, porAno, sistema } = input;
  exigirPositivo(principal, 'O principal');
  exigirPeriodos(periodos);
  if (!(taxaContratualAa >= 0)) throw new Error('A taxa contratual não pode ser negativa.');
  if (!(custosTransacao >= 0)) throw new Error('Os custos de captação não podem ser negativos.');
  const liquido = D(principal).minus(custosTransacao);
  if (liquido.lte(0)) throw new Error('Os custos de captação consomem todo o principal.');

  const i = taxaDoPeriodo(taxaContratualAa, porAno);
  const prestacao = D(pmt(i.toNumber(), periodos, principal));
  let saldoContrato = D(principal);
  const contrato = Array.from({ length: periodos }, (_, k) => {
    const juros = saldoContrato.mul(i);
    const ultimo = k === periodos - 1;
    const amortizacao = ultimo ? saldoContrato
      : sistema === 'bullet' ? D(0)
      : sistema === 'sac' ? D(principal).div(periodos)
      : prestacao.minus(juros);
    saldoContrato = saldoContrato.minus(amortizacao);
    return { juros, pagamento: juros.plus(amortizacao) };
  });

  const { taxa, linhas } = tabelaCustoAmortizado(liquido, contrato.map(c => c.pagamento));
  const cent = (x: Decimal) => centavos(x);
  const totalDespesa = linhas.reduce((s, l) => s.plus(l.despesa), D(0));
  return {
    valorInicial: cent(liquido),
    taxaEfetivaPeriodo: taxa.toNumber(),
    taxaEfetivaAnual: equivalente(taxa.toNumber(), porAno),
    taxaContratualAnual: taxaContratualAa,
    totalDespesa: cent(totalDespesa),
    totalJurosContratuais: cent(contrato.reduce((s, c) => s.plus(c.juros), D(0))),
    custosTransacao: centavos(custosTransacao),
    tabela: linhas.map((l, k) => ({
      periodo: k + 1,
      saldoInicial: cent(l.saldoInicial),
      despesaFinanceira: cent(l.despesa),
      jurosContratuais: cent(contrato[k].juros),
      custoApropriado: cent(l.despesa.minus(contrato[k].juros)),
      pagamento: cent(l.pagamento),
      saldoFinal: cent(l.saldoFinal),
    })),
  };
}

// ─────────────────── Arrendamento (arrendatário) ───────────────────

export interface ArrendamentoInput {
  /** Pagamento fixo de cada período. */
  parcela: number;
  periodos: number;
  porAno: number;
  /** Taxa incremental anual efetiva (fração). */
  taxaAa: number;
  /** Pagamento no início ou no fim de cada período. */
  pagamento: 'inicio' | 'fim';
  custosDiretos?: number;
  incentivos?: number;
  /** Estimativa de restauração do ativo, a valor presente. */
  restauracao?: number;
  /** Prazo de depreciação em períodos; ausente: o do contrato. */
  periodosDepreciacao?: number;
}

/**
 * CPC 06 (R2), itens 23 a 32: passivo pelo valor presente dos pagamentos ainda não
 * feitos; direito de uso = passivo + pagos na data + custos diretos − incentivos +
 * restauração; juros pela taxa do contrato e depreciação linear.
 */
export function arrendamento(input: ArrendamentoInput) {
  const { parcela, periodos, porAno, taxaAa, pagamento } = input;
  exigirPositivo(parcela, 'A parcela');
  exigirPeriodos(periodos);
  if (!(taxaAa >= 0)) throw new Error('A taxa não pode ser negativa.');
  const nDep = input.periodosDepreciacao ?? periodos;
  exigirPeriodos(nDep);
  const antecipado = pagamento === 'inicio';
  const i = taxaDoPeriodo(taxaAa, porAno);
  const p = D(parcela);

  const futuros = antecipado ? periodos - 1 : periodos;
  let passivoInicial = D(0);
  for (let k = 1; k <= futuros; k++) passivoInicial = passivoInicial.plus(p.div(D(1).plus(i).pow(k)));
  const pagoNaData = antecipado ? p : D(0);
  const direitoDeUso = passivoInicial.plus(pagoNaData).plus(input.custosDiretos ?? 0).minus(input.incentivos ?? 0).plus(input.restauracao ?? 0);
  if (direitoDeUso.lte(0)) throw new Error('Os incentivos superam o direito de uso.');
  const depreciacao = direitoDeUso.div(nDep);

  let passivo = passivoInicial;
  let ativo = direitoDeUso;
  let totalJuros = D(0);
  const saldos = [passivoInicial];
  const tabela = Array.from({ length: Math.max(periodos, nDep) }, (_, idx) => {
    const k = idx + 1;
    const inicial = passivo;
    // Antecipado: a 1ª parcela já saiu na data de início; as demais abrem o período.
    const paga = k > periodos ? D(0) : antecipado ? (k === 1 ? D(0) : p) : p;
    const juros = (antecipado ? inicial.minus(paga) : inicial).mul(i);
    passivo = inicial.plus(juros).minus(paga);
    if (k >= periodos) passivo = D(0);
    totalJuros = totalJuros.plus(juros);
    const dep = k <= nDep ? depreciacao : D(0);
    ativo = k >= nDep ? D(0) : ativo.minus(dep);
    saldos.push(passivo);
    return {
      periodo: k,
      passivoInicial: centavos(inicial),
      pagamento: centavos(paga),
      juros: centavos(juros),
      passivoFinal: centavos(passivo),
      depreciacao: centavos(dep),
      direitoDeUsoFinal: centavos(ativo),
      despesaTotal: centavos(juros.plus(dep)),
    };
  });
  // Circulante: o que vence em até 12 meses. Antecipado: a parcela que abre o segundo ano vence
  // exatamente em 12 meses e a tabela só a desconta no período seguinte, então sai daqui.
  const saldo12Meses = saldos[Math.min(porAno, saldos.length - 1)];
  const naoCirculante = antecipado && porAno < periodos ? saldo12Meses.minus(p) : saldo12Meses;
  return {
    passivoInicial: centavos(passivoInicial),
    direitoDeUso: centavos(direitoDeUso),
    pagoNaData: centavos(pagoNaData),
    passivoCirculante: centavos(D(centavos(passivoInicial)).minus(centavos(naoCirculante))),
    passivoNaoCirculante: centavos(naoCirculante),
    taxaPeriodo: i.toNumber(),
    depreciacaoPeriodo: centavos(depreciacao),
    totalJuros: centavos(totalJuros),
    totalPagamentos: centavos(p.mul(periodos)),
    tabela,
  };
}
