/**
 * Débitos: tributos federais em atraso, taxa legal e débito judicial.
 */

import { D, diasCorridos } from '../treasury/primitives';
import { daysInMonth } from '../utils/businessDays';
import { TaxaMensal, centavos, exigirOrdem, exigirPositivo, idMesDe, primeiroDia, rotuloMes, taxasDosMeses } from './comum';

// ─────────────────────── Tributos federais em atraso (Selic) ───────────────────────

export interface TributoEmAtrasoInput {
  valor: number;
  vencimento: Date;
  pagamento: Date;
  /** Selic acumulada em cada mês, em % com 2 casas (SGS 4390, a mesma da tabela da Receita). */
  selicMensal: TaxaMensal[];
}

/** Multa de mora: 0,33% por dia, até 20% (Lei 9.430/1996, art. 61). */
export const MULTA_MORA_DIA = 0.0033;
export const MULTA_MORA_TETO = 0.2;

/**
 * Lei 9.430/1996, art. 61: multa de 0,33% por dia de atraso (teto de 20%) e juros
 * pela SOMA SIMPLES das Selic mensais, do mês seguinte ao vencimento até o mês
 * anterior ao pagamento, mais 1% no mês do pagamento. Os juros incidem sobre o
 * tributo, sem a multa. Pago no mês do vencimento: só multa.
 */
export function tributoEmAtraso(input: TributoEmAtrasoInput) {
  const { valor, vencimento, pagamento, selicMensal } = input;
  exigirPositivo(valor, 'O valor do tributo');
  exigirOrdem(vencimento, pagamento, 'o vencimento', 'O pagamento');

  const diasAtraso = diasCorridos(vencimento, pagamento);
  const multaPercentual = D(MULTA_MORA_DIA).mul(diasAtraso);
  const multaAplicada = multaPercentual.gt(MULTA_MORA_TETO) ? D(MULTA_MORA_TETO) : multaPercentual;

  const mesVenc = idMesDe(vencimento);
  const mesPag = idMesDe(pagamento);
  const composicao: { mes: string; taxa: number; acumulado: number }[] = [];
  let soma = D(0);
  if (mesPag > mesVenc) {
    for (const { id, taxa } of taxasDosMeses(selicMensal, mesVenc + 1, mesPag - 1, 'Selic mensal')) {
      soma = soma.plus(taxa);
      composicao.push({ mes: rotuloMes(id), taxa: taxa.div(100).toNumber(), acumulado: soma.div(100).toNumber() });
    }
    soma = soma.plus(1);
    composicao.push({ mes: `${rotuloMes(mesPag)} (mês do pagamento)`, taxa: 0.01, acumulado: soma.div(100).toNumber() });
  }

  const multa = centavos(D(valor).mul(multaAplicada));
  const juros = centavos(D(valor).mul(soma).div(100));
  return {
    principal: centavos(valor),
    multa,
    juros,
    total: centavos(D(centavos(valor)).plus(multa).plus(juros)),
    diasAtraso,
    multaPercentual: multaAplicada.toNumber(),
    jurosPercentual: soma.div(100).toNumber(),
    composicao,
  };
}

// ─────────────────────────────── Taxa legal (Lei 14.905/2024) ───────────────────────────────

/** Início da vigência da taxa legal do art. 406 do Código Civil (Lei 14.905/2024). */
export const INICIO_TAXA_LEGAL = new Date(2024, 7, 30);

/**
 * Taxa legal de um mês (Resolução CMN 5.171/2024): fator Selic ÷ fator IPCA-15,
 * ambos do MÊS ANTERIOR, menos 1; nunca negativa; 6 casas em %.
 * @param fatorSelic produto dos fatores diários da Selic do mês anterior (8 casas)
 * @param ipca15 variação do IPCA-15 do mês anterior, em % (2 casas)
 */
export function taxaLegalDoMes(fatorSelic: number, ipca15: number): number {
  const t = D(fatorSelic).div(D(1).plus(D(ipca15).div(100))).minus(1).mul(100);
  return t.lte(0) ? 0 : t.toDecimalPlaces(6).toNumber();
}

export interface TaxaLegalInput {
  valor: number;
  inicio: Date;
  fim: Date;
  /** Taxa legal publicada de cada mês, em % com 6 casas (SGS 29543). */
  taxaLegalMensal: TaxaMensal[];
}

/** Juros da taxa legal de [inicio, fim): soma simples, pro rata por dias corridos (art. 6º da Resolução). */
function somaTaxaLegal(inicio: Date, fim: Date, serie: TaxaMensal[]) {
  let soma = D(0);
  const composicao: { mes: string; taxaDoMes: number; dias: number; diasDoMes: number; taxaAplicada: number }[] = [];
  if (diasCorridos(inicio, fim) <= 0) return { soma, composicao };
  const ultimoDia = new Date(fim.getFullYear(), fim.getMonth(), fim.getDate() - 1);
  for (const { id, taxa } of taxasDosMeses(serie, idMesDe(inicio), idMesDe(ultimoDia), 'taxa legal')) {
    const abre = primeiroDia(id);
    const fecha = primeiroDia(id + 1);
    const de = abre > inicio ? abre : inicio;
    const ate = fecha < fim ? fecha : fim;
    const dias = diasCorridos(de, ate);
    const diasDoMes = daysInMonth(abre);
    const aplicada = taxa.mul(dias).div(diasDoMes);
    soma = soma.plus(aplicada);
    composicao.push({ mes: rotuloMes(id), taxaDoMes: taxa.div(100).toNumber(), dias, diasDoMes, taxaAplicada: aplicada.div(100).toNumber() });
  }
  return { soma, composicao };
}

export function jurosTaxaLegal(input: TaxaLegalInput) {
  const { valor, inicio, fim, taxaLegalMensal } = input;
  exigirPositivo(valor, 'O valor');
  exigirOrdem(inicio, fim, 'a data inicial', 'A data final');
  if (diasCorridos(INICIO_TAXA_LEGAL, inicio) < 0) {
    throw new Error('A taxa legal vale a partir de 30/08/2024. Para período anterior, use o débito judicial, que combina os dois regimes.');
  }
  const { soma, composicao } = somaTaxaLegal(inicio, fim, taxaLegalMensal);
  const juros = centavos(D(valor).mul(soma).div(100));
  return {
    principal: centavos(valor),
    juros,
    total: centavos(D(centavos(valor)).plus(juros)),
    jurosPercentual: soma.div(100).toNumber(),
    dias: diasCorridos(inicio, fim),
    composicao,
  };
}

// ─────────────────────────────── Débito judicial ───────────────────────────────

export type RegimeJuros = 'misto' | 'um-por-cento' | 'taxa-legal' | 'sem-juros';

export interface DebitoJudicialInput {
  valor: number;
  /** Data do valor original (início da correção). */
  dataValor: Date;
  /** Data de atualização. */
  dataFinal: Date;
  /** Início dos juros (citação ou vencimento). Ausente: a data do valor. */
  inicioJuros?: Date;
  /** Variação mensal do índice de correção, em %. Vazio: sem correção. */
  indiceMensal?: TaxaMensal[];
  nomeIndice?: string;
  regimeJuros: RegimeJuros;
  taxaLegalMensal?: TaxaMensal[];
  /** Frações: 0.10 = 10%. */
  multa?: number;
  honorarios?: number;
}

/** Meses cheios entre datas, mais os dias que sobram sobre 30. */
function mesesComerciais(de: Date, ate: Date) {
  let meses = idMesDe(ate) - idMesDe(de);
  const aniversario = (m: number): Date => {
    const p = primeiroDia(idMesDe(de) + m);
    return new Date(p.getFullYear(), p.getMonth(), Math.min(de.getDate(), daysInMonth(p)));
  };
  if (aniversario(meses) > ate) meses--;
  const sobra = diasCorridos(aniversario(meses), ate);
  return D(meses).plus(D(Math.min(sobra, 30)).div(30));
}

/**
 * Atualização de débito judicial.
 *   corrigido = valor × Π(1 + índice do mês), do mês da data do valor ao mês
 *               ANTERIOR à atualização (prática das tabelas dos tribunais);
 *   juros     = corrigido × soma simples das taxas (1% a.m. até 29/08/2024 e taxa
 *               legal a partir de 30/08/2024, no regime misto);
 *   multa e honorários incidem sobre (corrigido + juros), cada um sobre a mesma
 *   base (CPC, art. 523, § 1º; STJ, REsp 1.757.033/DF).
 */
export function debitoJudicial(input: DebitoJudicialInput) {
  const { valor, dataValor, dataFinal, regimeJuros } = input;
  const inicioJuros = input.inicioJuros ?? dataValor;
  exigirPositivo(valor, 'O valor');
  exigirOrdem(dataValor, dataFinal, 'a data do valor', 'A data de atualização');
  exigirOrdem(inicioJuros, dataFinal, 'o início dos juros', 'A data de atualização');

  let fator = D(1);
  const correcaoMensal: { mes: string; variacao: number; fatorAcumulado: number }[] = [];
  if (input.indiceMensal) {
    for (const { id, taxa } of taxasDosMeses(input.indiceMensal, idMesDe(dataValor), idMesDe(dataFinal) - 1, input.nomeIndice ?? 'índice de correção')) {
      fator = fator.mul(D(1).plus(taxa.div(100)));
      correcaoMensal.push({ mes: rotuloMes(id), variacao: taxa.div(100).toNumber(), fatorAcumulado: fator.toNumber() });
    }
  }
  const valorCorrigido = centavos(D(valor).mul(fator));

  const fimUmPorCento = regimeJuros === 'misto' && INICIO_TAXA_LEGAL < dataFinal ? INICIO_TAXA_LEGAL : dataFinal;
  const usaUmPorCento = regimeJuros === 'um-por-cento' || (regimeJuros === 'misto' && inicioJuros < INICIO_TAXA_LEGAL);
  const jurosUmPorCento = usaUmPorCento ? mesesComerciais(inicioJuros, fimUmPorCento) : D(0);

  const inicioLegal = inicioJuros > INICIO_TAXA_LEGAL ? inicioJuros : INICIO_TAXA_LEGAL;
  const usaLegal = regimeJuros === 'misto' || regimeJuros === 'taxa-legal';
  const legal = usaLegal ? somaTaxaLegal(inicioLegal, dataFinal, input.taxaLegalMensal ?? []) : { soma: D(0), composicao: [] };

  const jurosPercentual = jurosUmPorCento.plus(legal.soma).div(100);
  const juros = centavos(D(valorCorrigido).mul(jurosPercentual));
  const subtotal = centavos(D(valorCorrigido).plus(juros));
  const multa = centavos(D(subtotal).mul(input.multa ?? 0));
  const honorarios = centavos(D(subtotal).mul(input.honorarios ?? 0));
  return {
    valorOriginal: centavos(valor),
    valorCorrigido,
    juros,
    subtotal,
    multa,
    honorarios,
    total: centavos(D(subtotal).plus(multa).plus(honorarios)),
    fatorCorrecao: fator.toNumber(),
    jurosPercentual: jurosPercentual.toNumber(),
    jurosUmPorCento: jurosUmPorCento.div(100).toNumber(),
    jurosTaxaLegal: legal.soma.div(100).toNumber(),
    correcaoMensal,
    taxaLegalMensal: legal.composicao,
  };
}

