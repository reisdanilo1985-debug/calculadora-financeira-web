/**
 * Cliente HTTP para a API da calculadora.
 */

import axios from 'axios';
import { cabecalhosAdmin } from './adminToken';
import { calcularLocal, podeCalcularLocal } from './calculoLocal';

const rawUrl = import.meta.env.VITE_API_URL || '';
const baseURL = rawUrl.endsWith('/api') ? rawUrl : (rawUrl ? `${rawUrl}/api` : '/api');

const api = axios.create({
  baseURL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

export interface CalculationMemoryRow {
  date: string;
  indexRate: number;
  dailyFactor: number;
  accumulatedFactor: number;
  balance: number;
  amortizationAmount?: number;
  contributionAmount?: number;
  isProjected: boolean;
  description?: string;
}

export interface CalculationResult {
  initialAmount: number;
  finalAmount: number;
  accumulatedFactor: number;
  variationPercent: number;
  startDate: string;
  endDate: string;
  indexType: string;
  dayCountBasis: number;
  totalAmortized: number;
  totalContributed?: number;
  memoryRows: CalculationMemoryRow[];
  hasProjections: boolean;
  projectionStartDate?: string;
  warning?: string;
  thesisType?: ThesisType;
  currency?: Currency;
  dcfResult?: DCFResult;
  fullFlowResult?: FullFlowResult;
  gracePeriodInfo?: GracePeriodInfo;
}

export interface CalculationRequest {
  initialAmount: number;
  startDate: string;
  endDate: string;
  indexType: string;
  dayCountBasis: number;
  prefixedRate?: number;
  spread?: {
    mode: 'percentage' | 'additive';
    value: number;
    /** Base da taxa adicional: 252 (dias úteis, B3) ou 360/365 (dias corridos) */
    additiveBase?: number;
  };
  amortizations?: {
    date: string;
    type: string;
    value: number;
    periodicity?: string;
    periodicEndDate?: string;
    isPeriodicPercentage?: boolean;
    /** OUT = amortização (padrão), IN = aporte */
    direction?: 'OUT' | 'IN';
  }[];
  futurePremises?: {
    startDate: string;
    endDate: string;
    rate: number;
  }[];
  thesisType?: ThesisType;
  currency?: Currency;
  // T2
  cashFlows?: { id?: string; date: string; amount: number; label?: string }[];
  discountRate?: number;
  referenceDate?: string;
  perpetuity?: DCFPerpetuity;
  // T3
  gracePeriod?: { type: GracePeriodType; endDate: string };
  // T4
  amortizationSystem?: AmortizationSystem;
  remunerationRate?: number;
  /** Nº de parcelas, na periodicidade de installmentPeriodicity */
  numberOfPeriods?: number;
  installmentPeriodicity?: Periodicity;
  // T5
  interestType?: InterestType;
  /** Base dos juros simples: valor original (padrão) ou valor corrigido. */
  simpleInterestBase?: 'ORIGINAL' | 'CORRIGIDO';
  interestRate?: number;
}

export type ThesisType = 'CORRECAO_SIMPLES' | 'VALOR_PRESENTE' | 'CORRECAO_COM_CARENCIA' | 'FLUXO_COMPLETO' | 'CORRECAO_COM_JUROS';
export type GracePeriodType = 'A' | 'B' | 'C' | 'D';
export type AmortizationSystem = 'SAC' | 'PRICE' | 'BULLET';
export type Currency = 'BRL' | 'USD' | 'EUR';
export type InterestType = 'SIMPLES' | 'COMPOSTA';

export interface DCFFlowResult {
  date: string;
  nominalAmount: number;
  pv: number;
  discountFactor: number;
  timeFractionYears: number;
  contributionPercent: number;
}

export type Periodicity = 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL';

/** Perpetuidade de Gordon (T2): fluxo base crescendo g % a.a. após o último fluxo */
export interface DCFPerpetuity {
  growthRate: number;
  periodicity: Periodicity;
  baseCashFlow?: number;
}

export interface DCFTerminalValue {
  date: string;
  baseCashFlow: number;
  growthRate: number;
  periodicity: Periodicity;
  periodDiscountRate: number;
  periodGrowthRate: number;
  nominalValue: number;
  discountFactor: number;
  timeFractionYears: number;
  pv: number;
  contributionPercent: number;
}

export interface DCFResult {
  referenceDate: string;
  discountRate: number;
  /** VP total (VPL com saídas), inclui a perpetuidade */
  totalPV: number;
  explicitPV: number;
  totalNominal: number;
  /** null quando algum VP é negativo */
  macaulayDuration: number | null;
  flows: DCFFlowResult[];
  terminalValue?: DCFTerminalValue;
  /** TIR em % a.a. */
  irr?: number;
  irrMonthly?: number;
  irrs?: number[];
  signChanges: number;
  irrWarning?: string;
}

export interface FullFlowMemoryRow {
  periodNumber: number;
  date: string;
  openingBalance: number;
  monetaryCorrection: number;
  interest: number;
  amortization: number;
  totalPayment: number;
  closingBalance: number;
  isGracePeriod: boolean;
  description?: string;
}

export interface FullFlowSystemSummary {
  system: AmortizationSystem;
  /** Parcela do 1º período após a carência */
  firstPayment: number;
  lastPayment: number;
  totalInterest: number;
  totalPayments: number;
}

export interface FullFlowResult {
  principal: number;
  annualRate: number;
  amortizationSystem: AmortizationSystem;
  currency: Currency;
  periodicity?: Periodicity;
  /** Taxa equivalente ao período das parcelas, em % */
  periodRate?: number;
  totalInterest: number;
  totalMonetaryCorrection: number;
  totalPayments: number;
  totalAmortized: number;
  rows: FullFlowMemoryRow[];
  /** SAC, Price e Bullet com o mesmo principal, taxa, prazo e carência */
  comparison?: FullFlowSystemSummary[];
}

export interface GracePeriodInfo {
  type: GracePeriodType;
  endDate: string;
  deferredInterest: number;
  interestPayments: number;
}

export interface PremisesRequiredResponse {
  error: string;
  premisesRequiredFrom: string;
  lastAvailableRate: number | null;
  lastAvailableDate: string | null;
  message: string;
}

export interface CacheStatusItem {
  indexType: string;
  lastDate: string | null;
  totalRecords: number;
  lastUpdated: string;
}

/** Executa um cálculo de correção financeira */
export async function runCalculation(request: CalculationRequest, signal?: AbortSignal): Promise<CalculationResult> {
  // Teses sem série externa (Valor Presente, Fluxo Completo, prefixada) calculam no aparelho com o
  // mesmo código do servidor: instantâneo e funciona offline. As demais dependem da API.
  if (podeCalcularLocal(request)) {
    const r = await calcularLocal(request);
    if (signal?.aborted) throw new axios.CanceledError();
    return r;
  }
  const { data } = await api.post<CalculationResult>('/calcular', request, { signal });
  return data;
}

/** Busca dados históricos de um índice */
export async function getIndexData(
  indexType: string,
  startDate: string,
  endDate: string
): Promise<{ data: { date: string; value: number }[]; warning?: string }> {
  const { data } = await api.get(`/indices/${indexType}`, {
    params: { dataInicial: startDate, dataFinal: endDate },
  });
  return data;
}

/** Busca status do cache de todos os índices */
export async function getCacheStatus(): Promise<CacheStatusItem[]> {
  const { data } = await api.get<CacheStatusItem[]>('/indices/cache/status');
  return data;
}

/** Força atualização de um índice (operação administrativa: header x-admin-token). */
export async function refreshIndex(indexType: string, adminToken: string | null = null): Promise<{ inserted: number; message: string }> {
  const { data } = await api.post(`/indices/${encodeURIComponent(indexType)}/refresh`, undefined, {
    headers: cabecalhosAdmin(adminToken),
  });
  return data;
}

// ── Comparador de Cenários ──────────────────────────────────────────────────

export interface CompareScenarioInput {
  label: string;
  indexType: string;
  dayCountBasis: number;
  prefixedRate?: number;
  spread?: { mode: 'percentage' | 'additive'; value: number; additiveBase?: number };
  futurePremises?: { startDate: string; endDate: string; rate: number }[];
}

export interface CompareScenarioPoint {
  date: string;
  variationPct: number;
  isProjected: boolean;
}

export interface CompareScenarioResult {
  label: string;
  indexType: string;
  finalAmount?: number;
  variationPercent?: number;
  accumulatedFactor?: number;
  hasProjections?: boolean;
  points?: CompareScenarioPoint[];
  warning?: string;
  error?: string;
  premisesRequiredFrom?: string;
  lastAvailableDate?: string;
  lastAvailableRate?: number;
}

export interface CompareRequest {
  initialAmount: number;
  startDate: string;
  endDate: string;
  currency?: string;
  scenarios: CompareScenarioInput[];
}

export interface CompareResult {
  initialAmount: number;
  startDate: string;
  endDate: string;
  currency: string;
  scenarios: CompareScenarioResult[];
}

/** Executa uma comparação de múltiplos cenários */
export async function runComparison(request: CompareRequest): Promise<CompareResult> {
  const { data } = await api.post<CompareResult>('/comparar/cenarios', request);
  return data;
}

// ── Câmbio e Moedas ──────────────────────────────────────────────────────────

export interface ExchangeRateData {
  currency: string;
  count: number;
  data: { date: string; sellValue: number }[];
  fonte?: string;
  /** A fonte da moeda falhou (sem cotação no período é `data` vazio sem `erro`). */
  erro?: string;
}

export interface ExchangeSummaryData {
  currency: string;
  periodStart: string;
  periodEnd: string;
  averageRate: number;
  minRate: number;
  minRateDate: string;
  maxRate: number;
  maxRateDate: string;
  crossRateUSD?: number;
}

/** Busca histórico de câmbio */
export async function getExchangeRates(
  currencies: string[],
  startDate: string,
  endDate: string
): Promise<ExchangeRateData[]> {
  const { data } = await api.get<ExchangeRateData[]>('/exchange/rates', {
    params: { currencies: currencies.join(','), startDate, endDate },
  });
  return data;
}

/** Busca sumário do câmbio no período */
export async function getExchangeSummary(
  currencies: string[],
  startDate: string,
  endDate: string
): Promise<ExchangeSummaryData[]> {
  const { data } = await api.get<ExchangeSummaryData[]>('/exchange/summary', {
    params: { currencies: currencies.join(','), startDate, endDate },
  });
  return data;
}

export interface LatestRate {
  currency: string;
  rate: number;
  date: string;
  fonte?: string;
}

/** Busca a cotação mais recente de todas as moedas */
export async function getLatestRates(): Promise<LatestRate[]> {
  const { data } = await api.get<LatestRate[]>('/exchange/latest');
  return data;
}

// ── Câmbio (PTAX - BCB Olinda) ────────────────────────────────────────────────

export interface PtaxQuote {
  date: string;
  buyRate: number;
  sellRate: number;
  buyParity?: number;
  sellParity?: number;
  bulletinType: string;
  timestamp: string;
}

export interface PtaxSummaryData {
  currency: string;
  periodStart: string;
  periodEnd: string;
  bulletinType: string;
  averageBuyRate: number;
  averageSellRate: number;
  minSellRate: number;
  minSellDate: string;
  maxSellRate: number;
  maxSellDate: string;
  businessDays: number;
  lastQuoteBuy: number;
  lastQuoteSell: number;
  lastQuoteDate: string;
  quotes: PtaxQuote[];
}

export interface BcbCurrency {
  simbolo: string;
  nomeFormatado: string;
  tipoMoeda: string;
}

/** Busca sumário PTAX de uma moeda no período */
export async function getPtaxSummary(
  currency: string,
  startDate: string,
  endDate: string,
  bulletin: string = 'Fechamento'
): Promise<PtaxSummaryData> {
  const { data } = await api.get<PtaxSummaryData>('/exchange/ptax/cotacao', {
    params: { currency, startDate, endDate, bulletin },
  });
  return data;
}

/** Busca moedas disponíveis no PTAX */
export async function getPtaxCurrencies(): Promise<BcbCurrency[]> {
  const { data } = await api.get<BcbCurrency[]>('/exchange/ptax/moedas');
  return data;
}

// ── Mercado e Tickers ────────────────────────────────────────────────────────
export interface MarketAsset {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  type: 'price' | 'yield' | 'index';
}

/** Busca cotações on-line de mercado */
export async function getMarketPulse(): Promise<MarketAsset[]> {
  const { data } = await api.get<MarketAsset[]>('/market/pulse');
  return data;
}

// ── Opções B3 ───────────────────────────────────────────────────────────────
export interface OptionLeg { id: string; symbol: string; instrument: 'OPTION' | 'UNDERLYING'; side: 'LONG' | 'SHORT'; optionType?: 'CALL' | 'PUT'; quantity: number; multiplier: number; strike?: number; expiry?: string; premium: number; impliedVolatility?: number; }
export interface OptionsCostSide { fixedPerOrder: number; perContract: number; percentNotional: number; }
export interface OptionsSimulationInput { strategyName?: string; market: { symbol: string; spot: number; valuationDate: string; riskFreeRate: number; rateConvention?: 'EFETIVA_252' | 'CONTINUA'; dividendYield: number; currency: 'BRL' }; legs: OptionLeg[]; costs: { entry: OptionsCostSide; exit: OptionsCostSide; exercisePerContract: number; includeExitCosts: boolean }; grid: { spotMin: number; spotMax: number; spotSteps: number; dateSteps: number; volatilityShift: number }; }
export interface OptionGreeks { delta: number; gamma: number; theta: number; vega: number; rho: number; }
export interface OptionsSimulationResult { summary: { initialPositionValue: number; netPremium: number; entryCosts: number; currentValue: number; currentPnl: number; breakEvens: number[]; maxProfit: number | null; maxLoss: number | null; profitUnlimited: boolean; lossUnlimited: boolean; greeks: OptionGreeks }; legs: { id: string; symbol: string; theoreticalPrice: number; marketPrice: number; impliedVolatility: number | null; positionValue: number; pnl: number; expired: boolean; greeks: OptionGreeks }[]; spots: number[]; dates: string[]; payoffCurve: { spot: number; pnl: number; value: number }[]; valuationCurves: { date: string; points: { spot: number; pnl: number; value: number }[] }[]; heatmap: { date: string; values: number[] }[]; warnings: string[]; }
export interface UnderlyingQuote {
  symbol: string;
  price: number;
  currency: string;
  timestamp: string;
  source: string;
  delayed: boolean;
}

export async function simulateOptions(request: OptionsSimulationInput): Promise<OptionsSimulationResult> {
  const { data } = await api.post<OptionsSimulationResult>('/options/simulate', request);
  return data;
}

export async function getOptionsUnderlying(symbol: string): Promise<UnderlyingQuote> {
  const { data } = await api.get<UnderlyingQuote>(`/options/underlying/${encodeURIComponent(symbol)}`);
  return data;
}

/** Verifica se premissas futuras são necessárias */
export async function checkPremisesRequired(
  indexType: string,
  endDate: string
): Promise<{ needsPremises: boolean; premisesRequiredFrom?: string; lastAvailableDate?: string }> {
  const { data } = await api.get('/calcular/premissas-necessarias', {
    params: { indexType, endDate },
  });
  return data;
}

// ── WACC (Damodaran) ──────────────────────────────────────────────────────────

export interface WaccMemorialStep {
  titulo: string;
  formula: string;
  formulaComValores: string;
  resultado: number;
  unidade: string;
  descricao: string;
}

export interface WaccResult {
  valorTotalFirma: number;
  pesoEquity: number;
  pesoDivida: number;
  betaAlavancado: number;
  custoEquity: number;
  custoDividaAfterTax: number;
  wacc: number;
  memorial: WaccMemorialStep[];
}

export interface WaccRequest {
  setor: string;
  pais: string;
  moeda: 'BRL' | 'USD' | 'EUR';
  taxaLivreDeRisco: number;
  /** Inflações usadas para levar a taxa livre de risco do dólar para a moeda (% a.a.); ausentes quando ela foi digitada. */
  inflacaoEsperada?: number;
  inflacaoUSD?: number;
  premioRiscoMercado: number;
  betaDesalavancado: number;
  premioRiscoPais: number;
  premioTamanho?: number;
  marketCap: number;
  dividaBruta: number;
  aliquotaIR: number;
  custoDividaPreTax: number;
}

export interface WaccSetor {
  id: string;
  nome: string;
  nomeEn: string;
  betaDesalavancado: number;
}

export interface WaccPais {
  codigo: string;
  nome: string;
  crp: number;
}

/** Executa o cálculo de WACC */
export async function runWaccCalculation(request: WaccRequest): Promise<WaccResult> {
  const { data } = await api.post<WaccResult>('/wacc/calcular', request);
  return data;
}

/** Busca setores com betas Damodaran */
export async function getWaccSetores(): Promise<WaccSetor[]> {
  const { data } = await api.get<WaccSetor[]>('/wacc/setores');
  return data;
}

/** Busca países com CRP */
export async function getWaccPaises(): Promise<WaccPais[]> {
  const { data } = await api.get<WaccPais[]>('/wacc/paises');
  return data;
}

/** Busca parâmetros de mercado sugeridos */
export async function getWaccMarketParams(): Promise<{ rf: number; erp: number; fonte: string }> {
  const { data } = await api.get('/wacc/parametros-mercado');
  return data;
}

// ── Retirement Architect ──────────────────────────────────────────────────────

export interface RetirementMemorialStep {
  titulo: string;
  formula: string;
  formulaComValores: string;
  resultado: number;
  unidade: string;
  descricao: string;
}

export interface RetirementAlert {
  tipo: 'danger' | 'warning' | 'info';
  mensagem: string;
}

export interface RetirementYearRow {
  ano: number;
  idade: number;
  patrimonioInicio: number;
  aportesAno: number;
  retornoNominal: number;
  gastoAno: number;
  beneficioINSS: number;
  rendaAluguel: number;
  patrimonioFim: number;
  taxaRetirada: number;
  esgotado: boolean;
}

export interface RetirementResultData {
  probabilidadeSucesso: number;
  saldoFinalP5: number;
  saldoFinalP50: number;
  saldoFinalP95: number;
  beneficioINSSMensal: number;
  rendaPatrimonioMensal: number;
  rendaTotalMensal: number;
  anoEsgotamentoP5: number | null;
  anoEsgotamentoP50: number | null;
  taxaRetiradaInicial: number;
  patrimonioAcumuladoAposentadoria: number;
  totalAportado: number;
  totalRendimento: number;
  projecaoAnualP50: RetirementYearRow[];
  memorial: RetirementMemorialStep[];
  alertas: RetirementAlert[];
}

export interface RetirementRequest {
  idadeAtual: number;
  idadeAposentadoria: number;
  expectativaVida?: number;
  genero: 'M' | 'F';
  patrimonioTributavel: number;
  saldoPGBL: number;
  saldoVGBL: number;
  rendaAluguel: number;
  aporteMensal: number;
  aportePGBL: number;
  aporteVGBL: number;
  incluirINSS: boolean;
  salarioContribuicao: number;
  tempoContribuicaoAnos: number;
  gastoMensalDesejado: number;
  incluirInflacaoMedica: boolean;
  gastoMensalSaude: number;
  perfilRisco: 'conservador' | 'moderado' | 'agressivo';
  ipcaMeta?: number;
  tabelaPGBL?: 'regressiva' | 'progressiva';
  numeroSimulacoes?: number;
}

/** Executa a simulação de aposentadoria (Monte Carlo) */
export async function runRetirementCalculation(request: RetirementRequest): Promise<RetirementResultData> {
  const { data } = await api.post<RetirementResultData>('/retirement/calcular', request);
  return data;
}

/** Busca perfis de risco calibrados para o Brasil */
export async function getRetirementPerfis(): Promise<{ id: string; retornoRealAnual: number; volatilidade: number; descricao: string }[]> {
  const { data } = await api.get('/retirement/perfis');
  return data;
}

// ─────────────────────────────── Tesouraria ──────────────────────────────────

export interface VerticeCurva {
  prazo: number;
  taxa: number;
}

export interface Proveniencia {
  fonte: string;
  ts: string;
  flagDesatualizado: boolean;
  /** Dia a que o valor se refere (aaaa-mm-dd). */
  dataDado?: string;
}

export interface PremissasSnapshot {
  dataRef: string;
  escalares: {
    cdiAa: number;
    selicMeta: number;
    ipcaFocus12m: number;
    usdbrl: number;
    eurusd: number;
    sofrAa: number;
    cupomUsdAa?: number;
    cupomEurAa?: number;
  };
  curvas: {
    diPre?: VerticeCurva[];
    cupomUsd?: VerticeCurva[];
    cupomEur?: VerticeCurva[];
    ust?: VerticeCurva[];
    real?: VerticeCurva[];
  };
  proveniencia: Record<string, Proveniencia>;
}

/** Busca o snapshot de premissas de mercado (com cache/LKG no servidor). */
export async function getPremissasTesouraria(): Promise<PremissasSnapshot> {
  const { data } = await api.get<PremissasSnapshot>('/tesouraria/premissas');
  return data;
}

/** Força a reconstrução do snapshot de premissas (operação administrativa: header x-admin-token). */
export async function refreshPremissasTesouraria(adminToken: string | null = null): Promise<PremissasSnapshot> {
  const { data } = await api.post<PremissasSnapshot>('/tesouraria/premissas/refresh', {}, {
    headers: cabecalhosAdmin(adminToken),
  });
  return data;
}

/** Executa um calculador de Tesouraria. Retorna o objeto estruturado do core. */
export async function runTesourariaCalc<T = any>(nome: string, body: Record<string, any>): Promise<T> {
  const { data } = await api.post<T>(`/tesouraria/calc/${nome}`, body);
  return data;
}

export default api;
