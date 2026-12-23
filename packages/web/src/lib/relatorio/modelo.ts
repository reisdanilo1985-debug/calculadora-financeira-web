/**
 * Relatório exportado, sem formato: o mesmo conteúdo alimenta o PDF (`pdf.ts`) e o Excel (`excel.ts`).
 * Só organiza e rotula o que o motor calculou; nenhum número é recalculado aqui além dos que a tela já mostra
 * (ganho) e dos totais de coluna.
 */
import { ehMensal } from '@/lib/indices';
import type { CalculationResult } from '@/lib/api';
import { montarCronograma, colunasCronograma, notaCronograma } from '@/lib/cronograma';
import { fmtNum, fmtTaxa } from '@/lib/formatacao';
import { linhasMemorial } from '@/lib/memorial';
import { entradasLegiveis } from '@/lib/compartilhar';
import { nomeTese } from '@/lib/resumo';
import type { FormSnapshot } from '@/lib/snapshot';
import { INDEX_LABELS, BASIS_LABELS, formatDate } from '@/lib/utils';

export type TipoValor = 'moeda' | 'taxa' | 'pct' | 'fator' | 'inteiro' | 'anos' | 'data' | 'texto';
export type Moeda = 'BRL' | 'USD' | 'EUR';

export interface Indicador {
  rotulo: string;
  /** `pct` e `taxa` em pontos percentuais (12,5 = 12,5%). */
  valor: number | string | null;
  tipo: TipoValor;
  tom?: 'alta' | 'queda';
}
export interface ParTexto { rotulo: string; valor: string }

export interface ColunaTabela { chave: string; rotulo: string; tipo: TipoValor }
export type Celula = number | string | Date | null;
export type Destaque = 'premissa' | 'evento' | 'carencia';
export interface TabelaRelatorio {
  id: 'memoria' | 'cronograma' | 'fluxos' | 'comparacao';
  /** Nome da aba no Excel. */
  aba: string;
  titulo: string;
  colunas: ColunaTabela[];
  linhas: Record<string, Celula>[];
  destaques: (Destaque | undefined)[];
  /** Total exibido no fim da tabela (PDF) e no Resumo (Excel). */
  totais?: Record<string, number>;
  nota?: string;
}

export interface Relatorio {
  tese: string;
  titulo: string;
  periodo: string;
  moeda: Moeda;
  heroi: { rotulo: string; valor: number };
  kpis: Indicador[];
  /** Lista completa de resultados (Excel, aba Resumo). `total` = coluna somável da tabela principal. */
  resultados: (Indicador & { id?: string; total?: string })[];
  /** PDF: lista os resultados que não couberam no topo (indicadores). */
  resultadosNoPdf?: boolean;
  parametros: ParTexto[];
  memorial: ParTexto[];
  avisos: string[];
  grafico?: { titulo: string; chaveY: string; tabela: TabelaRelatorio['id'] };
  tabelas: TabelaRelatorio[];
  geradoEm: Date;
}

export const SIMBOLO: Record<Moeda, string> = { BRL: 'R$', USD: 'US$', EUR: '€' };

/** Data civil (UTC 00:00) de um valor ISO da API: o dia que a tela mostra, sem deslocamento de fuso. */
export function dataCivil(iso: string): Date {
  const [d, m, a] = formatDate(new Date(iso)).split('/').map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}
const br = (iso: string) => formatDate(new Date(iso));
/** Observações do motor trazem valores com ponto decimal ("1235307717.65"): exibe em pt-BR. */
export const observacaoBR = (t: string | undefined): string | null =>
  t ? t.replace(/(?<![\d.,/])-?\d+\.\d{2,6}(?![\d.,/])/g, n => fmtNum(Number(n), 2)) : null;
const tomDe = (n: number): 'alta' | 'queda' | undefined => (n > 0 ? 'alta' : n < 0 ? 'queda' : undefined);

export function montarRelatorio(r: CalculationResult, opcoes: { snapshot?: FormSnapshot; calculadoEm?: Date; geradoEm?: Date } = {}): Relatorio {
  const geradoEm = opcoes.geradoEm ?? new Date();
  const moeda: Moeda = r.currency ?? 'BRL';
  const parametros: ParTexto[] = opcoes.snapshot
    ? entradasLegiveis(opcoes.snapshot, 8).slice(1)
    : [];
  const comum = {
    tese: r.thesisType ?? 'CORRECAO_SIMPLES',
    moeda,
    memorial: linhasMemorial(r, opcoes.calculadoEm ?? geradoEm, opcoes.snapshot),
    geradoEm,
  };
  if (r.thesisType === 'VALOR_PRESENTE' && r.dcfResult) return relatorioVP(r, comum, parametros);
  if (r.thesisType === 'FLUXO_COMPLETO' && r.fullFlowResult) return relatorioFluxo(r, comum, parametros);
  return relatorioCorrecao(r, comum, parametros, opcoes.snapshot);
}

type Comum = Pick<Relatorio, 'tese' | 'moeda' | 'memorial' | 'geradoEm'>;

/** "110,00% do CDI", "IPCA + 6,00% a.a." ou só o índice. */
function indiceComSpread(indice: string, s?: FormSnapshot): string {
  if (!s || s.spreadMode === 'none' || !s.spreadValue) return indice;
  return s.spreadMode === 'percentage' ? `${fmtTaxa(s.spreadValue)} do ${indice}` : `${indice} + ${fmtTaxa(s.spreadValue)} a.a.`;
}

function relatorioCorrecao(r: CalculationResult, comum: Comum, parametros: ParTexto[], snapshot?: FormSnapshot): Relatorio {
  const s = SIMBOLO[comum.moeda];
  const mensal = ehMensal(r.indexType);
  const indice = INDEX_LABELS[r.indexType] ?? r.indexType;
  const aportado = r.totalContributed ?? 0;
  // mesma conta da tela (ResultsSummary): saldo + devolvido − posto
  const ganho = r.finalAmount + r.totalAmortized - r.initialAmount - aportado;
  const temAmort = r.memoryRows.some(l => !!l.amortizationAmount);
  const temAporte = r.memoryRows.some(l => !!l.contributionAmount);
  const temObs = r.memoryRows.some(l => !!l.description);

  const colunas: ColunaTabela[] = [
    { chave: 'data', rotulo: 'Data', tipo: 'data' },
    { chave: 'taxa', rotulo: mensal ? 'Índice do mês (%)' : 'Taxa (% a.a.)', tipo: 'taxa' },
    { chave: 'fator', rotulo: mensal ? 'Fator do período' : 'Fator diário', tipo: 'fator' },
    { chave: 'acumulado', rotulo: 'Fator acumulado', tipo: 'fator' },
    ...(temAmort ? [{ chave: 'amortizacao', rotulo: `Amortização (${s})`, tipo: 'moeda' as const }] : []),
    ...(temAporte ? [{ chave: 'aporte', rotulo: `Aporte (${s})`, tipo: 'moeda' as const }] : []),
    { chave: 'saldo', rotulo: `Saldo (${s})`, tipo: 'moeda' },
    ...(r.hasProjections ? [{ chave: 'premissa', rotulo: 'Premissa', tipo: 'texto' as const }] : []),
    ...(temObs ? [{ chave: 'obs', rotulo: 'Observação', tipo: 'texto' as const }] : []),
  ];
  const memoria: TabelaRelatorio = {
    id: 'memoria',
    aba: 'Memória de Cálculo',
    titulo: 'Memória de cálculo',
    colunas,
    linhas: r.memoryRows.map(l => ({
      data: dataCivil(l.date),
      taxa: l.indexRate,
      fator: l.dailyFactor,
      acumulado: l.accumulatedFactor,
      amortizacao: l.amortizationAmount || null,
      aporte: l.contributionAmount || null,
      saldo: l.balance,
      premissa: l.isProjected ? 'Sim' : null,
      obs: observacaoBR(l.description),
    })),
    destaques: r.memoryRows.map(l =>
      l.amortizationAmount || l.contributionAmount ? 'evento' : l.isProjected ? 'premissa' : undefined),
  };

  const avisos: string[] = [];
  if (r.hasProjections) {
    avisos.push(r.projectionStartDate
      ? `Contém premissas: as linhas de ${br(r.projectionStartDate)} em diante usam a taxa informada, porque o índice ainda não tinha sido publicado.`
      : 'Contém premissas para datas sem índice publicado.');
  }
  if (r.warning) avisos.push(r.warning);

  return {
    ...comum,
    titulo: `${nomeTese(comum.tese)} · ${indiceComSpread(indice, snapshot)}`,
    periodo: `${br(r.startDate)} a ${br(r.endDate)}`,
    heroi: { rotulo: `Valor corrigido em ${br(r.endDate)}`, valor: r.finalAmount },
    kpis: [
      { rotulo: 'Principal', valor: r.initialAmount, tipo: 'moeda' },
      { rotulo: 'Correção', valor: r.variationPercent, tipo: 'pct', tom: tomDe(r.variationPercent) },
      { rotulo: 'Fator acumulado', valor: r.accumulatedFactor, tipo: 'fator' },
      { rotulo: 'Ganho bruto', valor: ganho, tipo: 'moeda', tom: tomDe(ganho) },
    ],
    resultados: [
      { id: 'inicial', rotulo: 'Montante inicial', valor: r.initialAmount, tipo: 'moeda' },
      { id: 'final', rotulo: 'Valor corrigido', valor: r.finalAmount, tipo: 'moeda' },
      { id: 'fator', rotulo: 'Fator acumulado', valor: r.accumulatedFactor, tipo: 'fator' },
      { id: 'variacao', rotulo: 'Variação', valor: r.variationPercent, tipo: 'pct', tom: tomDe(r.variationPercent) },
      ...(r.totalAmortized ? [{ id: 'amortizado', rotulo: 'Total amortizado', valor: r.totalAmortized, tipo: 'moeda' as const, total: 'amortizacao' }] : []),
      ...(aportado ? [{ id: 'aportado', rotulo: 'Total aportado', valor: aportado, tipo: 'moeda' as const, total: 'aporte' }] : []),
      ...(r.gracePeriodInfo?.deferredInterest ? [{ rotulo: 'Juros diferidos na carência', valor: r.gracePeriodInfo.deferredInterest, tipo: 'moeda' as const }] : []),
      ...(r.gracePeriodInfo?.interestPayments ? [{ rotulo: 'Juros pagos na carência', valor: r.gracePeriodInfo.interestPayments, tipo: 'moeda' as const }] : []),
      { id: 'ganho', rotulo: 'Ganho bruto', valor: ganho, tipo: 'moeda', tom: tomDe(ganho) },
      { rotulo: 'Linhas da memória', valor: r.memoryRows.length, tipo: 'inteiro' },
      { rotulo: 'Contém premissas futuras', valor: r.hasProjections ? 'Sim' : 'Não', tipo: 'texto' },
    ],
    parametros: parametros.length ? parametros : [
      { rotulo: 'Indexador', valor: `${indice} · ${BASIS_LABELS[r.dayCountBasis] ?? r.dayCountBasis}` },
      { rotulo: 'Período', valor: `${br(r.startDate)} a ${br(r.endDate)}` },
    ],
    avisos,
    grafico: r.memoryRows.length > 1 ? { titulo: 'Evolução do saldo', chaveY: 'saldo', tabela: 'memoria' } : undefined,
    tabelas: [memoria],
  };
}

const NOME_PERIODO: Record<string, string> = { MONTHLY: 'mensais', QUARTERLY: 'trimestrais', SEMIANNUAL: 'semestrais', ANNUAL: 'anuais' };
const NOME_SISTEMA: Record<string, string> = { SAC: 'SAC', PRICE: 'Price', BULLET: 'Bullet' };

function relatorioFluxo(r: CalculationResult, comum: Comum, parametros: ParTexto[]): Relatorio {
  const ff = r.fullFlowResult!;
  const c = montarCronograma(ff);
  const s = SIMBOLO[comum.moeda];
  const cols = colunasCronograma(c);
  const temObs = c.linhas.some(l => l.descricao || l.carencia);
  const cronograma: TabelaRelatorio = {
    id: 'cronograma',
    aba: 'Cronograma',
    titulo: 'Cronograma de amortização',
    colunas: [
      { chave: 'numero', rotulo: '#', tipo: 'inteiro' },
      { chave: 'data', rotulo: 'Data', tipo: 'data' },
      ...cols.map(k => ({ chave: k.chave, rotulo: `${k.rotulo} (${s})`, tipo: 'moeda' as const })),
      ...(temObs ? [{ chave: 'obs', rotulo: 'Observação', tipo: 'texto' as const }] : []),
    ],
    linhas: c.linhas.map(l => ({
      numero: l.numero,
      data: dataCivil(l.data),
      ...Object.fromEntries(cols.map(k => [k.chave, l[k.chave]])),
      obs: observacaoBR(l.descricao) ?? (l.carencia ? 'Carência' : null),
    })),
    destaques: c.linhas.map(l => (l.carencia ? 'carencia' : undefined)),
    totais: {
      juros: c.totalJuros,
      ...(c.totalCapitalizado > 0 ? { capitalizado: c.totalCapitalizado } : {}),
      ...(c.totalDiferido > 0 ? { diferido: c.totalDiferido, diferidoPago: c.totalDiferido } : {}),
      amortizacao: c.totalAmortizado,
      parcela: c.totalPago,
    },
    nota: notaCronograma(c),
  };
  const tabelas = [cronograma];
  if (ff.comparison?.length) {
    tabelas.push({
      id: 'comparacao',
      aba: 'Comparação',
      titulo: 'Comparação entre sistemas',
      colunas: [
        { chave: 'sistema', rotulo: 'Sistema', tipo: 'texto' },
        { chave: 'primeira', rotulo: `1ª parcela (${s})`, tipo: 'moeda' },
        { chave: 'ultima', rotulo: `Última parcela (${s})`, tipo: 'moeda' },
        { chave: 'juros', rotulo: `Total de juros (${s})`, tipo: 'moeda' },
        { chave: 'pago', rotulo: `Total pago (${s})`, tipo: 'moeda' },
      ],
      linhas: ff.comparison.map(k => {
        const atual = k.system === ff.amortizationSystem;
        return {
          sistema: `${NOME_SISTEMA[k.system] ?? k.system}${atual ? ' (escolhido)' : ''}`,
          primeira: atual ? c.primeiraParcela : k.firstPayment,
          ultima: atual ? c.ultimaParcela : k.lastPayment,
          juros: atual ? c.totalJuros : k.totalInterest,
          pago: atual ? c.totalPago : k.totalPayments,
        };
      }),
      destaques: ff.comparison.map(k => (k.system === ff.amortizationSystem ? 'premissa' : undefined)),
      nota: 'Mesmo principal, taxa, prazo e carência nos três sistemas.',
    });
  }
  const sistema = NOME_SISTEMA[ff.amortizationSystem] ?? ff.amortizationSystem;
  return {
    ...comum,
    titulo: `${nomeTese(comum.tese)} · ${sistema}`,
    periodo: `${br(r.startDate)} a ${br(r.endDate)}`,
    heroi: { rotulo: 'Total pago', valor: c.totalPago },
    kpis: [
      { rotulo: 'Principal', valor: c.principal, tipo: 'moeda' },
      { rotulo: 'Total de juros', valor: c.totalJuros, tipo: 'moeda' },
      { rotulo: '1ª parcela', valor: c.primeiraParcela, tipo: 'moeda' },
      { rotulo: 'Última parcela', valor: c.ultimaParcela, tipo: 'moeda' },
    ],
    resultados: [
      { rotulo: 'Principal', valor: c.principal, tipo: 'moeda' },
      { rotulo: 'Taxa (% a.a.)', valor: ff.annualRate, tipo: 'taxa' },
      ...(ff.periodRate != null ? [{ rotulo: 'Taxa do período (%)', valor: ff.periodRate, tipo: 'taxa' as const }] : []),
      { rotulo: 'Parcelas', valor: c.linhas.length, tipo: 'inteiro' },
      { rotulo: 'Total pago', valor: c.totalPago, tipo: 'moeda', total: 'parcela' },
      { rotulo: 'Total de juros', valor: c.totalJuros, tipo: 'moeda', total: 'juros' },
      { rotulo: 'Total amortizado', valor: c.totalAmortizado, tipo: 'moeda', total: 'amortizacao' },
      ...(c.totalCapitalizado > 0 ? [{ rotulo: 'Juros capitalizados na carência', valor: c.totalCapitalizado, tipo: 'moeda' as const, total: 'capitalizado' }] : []),
      ...(c.totalDiferido > 0 ? [{ rotulo: 'Juros diferidos na carência', valor: c.totalDiferido, tipo: 'moeda' as const, total: 'diferido' }] : []),
    ],
    parametros: parametros.length ? parametros : [
      { rotulo: 'Sistema', valor: sistema },
      { rotulo: 'Taxa', valor: `${fmtTaxa(ff.annualRate)} a.a.` },
      { rotulo: 'Parcelas', valor: `${c.linhas.length} (${NOME_PERIODO[ff.periodicity ?? 'MONTHLY']})` },
    ],
    avisos: [notaCronograma(c)],
    grafico: c.linhas.length > 1 ? { titulo: 'Saldo devedor após cada parcela', chaveY: 'saldoFinal', tabela: 'cronograma' } : undefined,
    tabelas,
  };
}

function relatorioVP(r: CalculationResult, comum: Comum, parametros: ParTexto[]): Relatorio {
  const d = r.dcfResult!;
  const s = SIMBOLO[comum.moeda];
  const temSaida = d.flows.some(f => f.nominalAmount < 0);
  const tv = d.terminalValue;
  const linhas: Record<string, Celula>[] = d.flows.map(f => ({
    data: dataCivil(f.date), descricao: 'Fluxo', prazo: f.timeFractionYears, nominal: f.nominalAmount,
    fator: f.discountFactor, vp: f.pv, participacao: temSaida ? null : f.contributionPercent,
  }));
  if (tv) {
    linhas.push({
      data: dataCivil(tv.date), descricao: `Perpetuidade (g ${fmtTaxa(tv.growthRate)} a.a.)`, prazo: tv.timeFractionYears,
      nominal: tv.nominalValue, fator: tv.discountFactor, vp: tv.pv, participacao: temSaida ? null : tv.contributionPercent,
    });
  }
  const fluxos: TabelaRelatorio = {
    id: 'fluxos',
    aba: 'Fluxos',
    titulo: 'Fluxos descontados',
    colunas: [
      { chave: 'data', rotulo: 'Data', tipo: 'data' },
      ...(tv ? [{ chave: 'descricao', rotulo: 'Descrição', tipo: 'texto' as const }] : []),
      { chave: 'prazo', rotulo: 'Prazo (anos)', tipo: 'anos' },
      { chave: 'nominal', rotulo: `Valor nominal (${s})`, tipo: 'moeda' },
      { chave: 'fator', rotulo: 'Fator de desconto', tipo: 'fator' },
      { chave: 'vp', rotulo: `Valor presente (${s})`, tipo: 'moeda' },
      ...(temSaida ? [] : [{ chave: 'participacao', rotulo: 'Participação (%)', tipo: 'taxa' as const }]),
    ],
    linhas,
    destaques: linhas.map((_, i) => (tv && i === linhas.length - 1 ? 'premissa' : undefined)),
    totais: { ...(tv ? {} : { nominal: d.totalNominal }), vp: d.totalPV },
  };
  const rotulo = temSaida ? 'Valor presente líquido (VPL)' : 'Valor presente';
  return {
    ...comum,
    titulo: `${nomeTese(comum.tese)} · ${fmtTaxa(d.discountRate)} a.a.`,
    periodo: `Data de referência ${br(d.referenceDate)}`,
    heroi: { rotulo: `${rotulo} em ${br(d.referenceDate)}`, valor: d.totalPV },
    kpis: [
      { rotulo: 'Valor nominal', valor: d.totalNominal, tipo: 'moeda' },
      { rotulo: 'Taxa de desconto', valor: d.discountRate, tipo: 'pct' },
      { rotulo: 'TIR (a.a.)', valor: d.irr ?? null, tipo: 'pct', tom: d.irr == null ? undefined : tomDe(d.irr - d.discountRate) },
      tv
        ? { rotulo: 'Valor terminal (VP)', valor: tv.pv, tipo: 'moeda' }
        : d.macaulayDuration != null
          ? { rotulo: 'Duration', valor: d.macaulayDuration, tipo: 'anos' }
          : { rotulo: 'TIR (a.m.)', valor: d.irrMonthly ?? null, tipo: 'pct' },
    ],
    resultados: [
      { rotulo, valor: d.totalPV, tipo: 'moeda', total: 'vp' },
      { rotulo: 'Valor nominal dos fluxos', valor: d.totalNominal, tipo: 'moeda', ...(tv ? {} : { total: 'nominal' }) },
      ...(tv ? [
        { rotulo: 'VP dos fluxos explícitos', valor: d.explicitPV, tipo: 'moeda' as const },
        { rotulo: 'VP da perpetuidade', valor: tv.pv, tipo: 'moeda' as const },
      ] : []),
      { rotulo: 'Taxa de desconto (% a.a.)', valor: d.discountRate, tipo: 'taxa' },
      { rotulo: 'TIR (% a.a.)', valor: d.irr ?? 'não definida', tipo: d.irr == null ? 'texto' : 'taxa' },
      ...(d.irrMonthly != null ? [{ rotulo: 'TIR (% a.m.)', valor: d.irrMonthly, tipo: 'taxa' as const }] : []),
      { rotulo: 'Duration de Macaulay (anos)', valor: d.macaulayDuration ?? 'não definida', tipo: d.macaulayDuration == null ? 'texto' : 'anos' },
    ],
    parametros: parametros.length ? parametros : [{ rotulo: 'Taxa de desconto', valor: `${fmtTaxa(d.discountRate)} a.a.` }],
    avisos: d.irrWarning ? [d.irrWarning] : [],
    tabelas: [fluxos],
  };
}
