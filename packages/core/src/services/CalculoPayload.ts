/**
 * Núcleo do endpoint POST /calcular, sem Express nem I/O: validação do payload, datas civis,
 * regras de entrada de cada tese, chamada ao motor e serialização da resposta.
 *
 * Existe no core para que o servidor (api/routes/calculate.ts) e o aparelho (web, modo offline)
 * executem EXATAMENTE o mesmo código — paridade por construção. Teses que dependem de série
 * externa (CDI, IPCA…) buscam os dados na API e chamam `calcularComDados`.
 */

import { z } from 'zod';
import {
  CalculationInput,
  IndexType,
  DayCountBasis,
  ThesisType,
  AmortizationSystem,
  GracePeriodType,
  InterestType,
  Currency,
  DCFPerpetuityConfig,
  PeriodicityType,
} from '../models/types';
import { MissingIndexDataError } from '../models/errors';
import { calculate, getPremisesRequiredFrom } from './CalculationEngine';
import { parseDataCivil } from '../treasury/primitives';
import { LIMITES, MSG_MAX_PARCELAS, MSG_MAX_FLUXOS } from './limites';
import { monthsPerPeriod } from '../utils/periodicity';

/** Resposta HTTP equivalente (status + corpo JSON) */
export interface RespostaCalculo {
  status: number;
  body: any;
}

const num = () => z.number({ invalid_type_error: 'deve ser número' }).finite('deve ser um número finito');

const amortizationSchema = z.object({
  date: z.string(),
  type: z.enum(['FIXED', 'PERCENTAGE', 'PERIODIC']),
  value: num(),
  // Enum fechado: periodicidade desconhecida travava a expansão do cronograma (E09)
  periodicity: z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']).optional(),
  periodicEndDate: z.string().optional(),
  isPeriodicPercentage: z.boolean().optional(),
  direction: z.enum(['OUT', 'IN']).optional(),
});

export const calculateBodySchema = z.object({
  thesisType: z.string().optional(),
  initialAmount: num().optional(),
  startDate: z.string(),
  endDate: z.string().optional(),
  indexType: z.string().optional(),
  dayCountBasis: z.union([z.string(), num()]).optional(),
  currency: z.string().optional(),
  prefixedRate: num().optional(),
  spread: z
    .object({
      mode: z.enum(['percentage', 'additive']),
      value: num(),
      additiveBase: z.union([z.string(), num()]).optional(),
    })
    .optional(),
  amortizations: z.array(amortizationSchema).max(LIMITES.maxFluxos, MSG_MAX_FLUXOS).optional(),
  futurePremises: z.array(z.object({ startDate: z.string(), endDate: z.string(), rate: num() })).max(LIMITES.maxPremissas, `Limite de ${LIMITES.maxPremissas} premissas futuras.`).optional(),
  gracePeriod: z.object({ type: z.string(), endDate: z.string() }).optional(),
  cashFlows: z
    .array(z.object({ id: z.string().optional(), date: z.string(), amount: num(), label: z.string().optional() }))
    .max(LIMITES.maxFluxos, MSG_MAX_FLUXOS)
    .optional(),
  discountRate: num().optional(),
  referenceDate: z.string().optional(),
  perpetuity: z
    .object({
      growthRate: num(),
      periodicity: z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']),
      baseCashFlow: num().optional(),
    })
    .optional(),
  amortizationSystem: z.string().optional(),
  remunerationRate: num().optional(),
  numberOfPeriods: num().int('deve ser um número inteiro de parcelas').min(1, 'deve ser pelo menos 1').max(LIMITES.maxParcelas, MSG_MAX_PARCELAS).optional(),
  installmentPeriodicity: z.enum(['MONTHLY', 'QUARTERLY', 'SEMIANNUAL', 'ANNUAL']).optional(),
  interestType: z.string().optional(),
  simpleInterestBase: z.enum(['ORIGINAL', 'CORRIGIDO']).optional(),
  interestRate: num().optional(),
});

export interface CalculateRequest {
  // Tese
  thesisType?: ThesisType;
  // Campos comuns
  initialAmount: number;
  startDate: string;
  endDate: string;
  indexType: IndexType;
  dayCountBasis: DayCountBasis;
  currency?: Currency;
  // T1/T3/T5
  prefixedRate?: number;
  spread?: {
    mode: 'percentage' | 'additive';
    value: number;
    additiveBase?: DayCountBasis;
  };
  amortizations?: {
    date: string;
    type: string;
    value: number;
    periodicity?: string;
    periodicEndDate?: string;
    isPeriodicPercentage?: boolean;
    /** OUT = amortização (default), IN = aporte/captação */
    direction?: string;
  }[];
  futurePremises?: {
    startDate: string;
    endDate: string;
    rate: number;
  }[];
  // T3 – Carência
  gracePeriod?: {
    type: GracePeriodType;
    endDate: string;
  };
  // T2 – Valor Presente
  cashFlows?: {
    id?: string;
    date: string;
    amount: number;
    label?: string;
  }[];
  discountRate?: number;
  referenceDate?: string;
  perpetuity?: DCFPerpetuityConfig;
  // T4 – Fluxo Completo
  amortizationSystem?: AmortizationSystem;
  remunerationRate?: number;
  numberOfPeriods?: number;
  installmentPeriodicity?: PeriodicityType;
  // T5 – Correção com Juros
  interestType?: InterestType;
  simpleInterestBase?: 'ORIGINAL' | 'CORRIGIDO';
  interestRate?: number;
}

/** Data informada no payload que não pôde ser lida como data civil */
export class DataInvalidaError extends Error {
  constructor(campo: string, valor: unknown) {
    super(`Data inválida em ${campo}: "${String(valor)}". Use uma data real entre ${LIMITES.anoMin} e ${LIMITES.anoMax} (AAAA-MM-DD).`);
    this.name = 'DataInvalidaError';
  }
}

/**
 * Lê a data do payload como DATA CIVIL (meia-noite local), igual em qualquer
 * fuso de servidor: vale a data escrita ('2025-01-03', '2025-01-03T12:00:00',
 * '2025-01-03T00:00:00Z' → 03/01/2025). `new Date(str)` lia 'AAAA-MM-DD' como
 * UTC e, num servidor em São Paulo, recuava um dia.
 */
export function dataCivil(valor: unknown, campo: string): Date {
  const d = typeof valor === 'string' ? parseDataCivil(valor, null) : null;
  if (!d || d.getFullYear() < LIMITES.anoMin || d.getFullYear() > LIMITES.anoMax) throw new DataInvalidaError(campo, valor);
  return d;
}

/** Normaliza a base do spread aditivo (a UI e o Excel podem mandar número ou texto) */
export function normalizeSpread<T extends { mode: 'percentage' | 'additive'; value: number; additiveBase?: any }>(
  spread: T | undefined
): T | undefined {
  if (!spread) return spread;
  const base = spread.additiveBase;
  return base === undefined || base === null || base === ''
    ? { ...spread, additiveBase: undefined }
    : { ...spread, additiveBase: Number(base) as DayCountBasis };
}

/** Data em dd/mm/aaaa para textos exibidos ao usuário (campos de dados seguem ISO). */
export function dataBrMensagem(d?: Date): string | undefined {
  if (!d || isNaN(d.getTime())) return undefined;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

export function missingDataResponse(error: MissingIndexDataError, endDate: Date, indexData: any[], indexType?: string) {
  const requiredFrom = getPremisesRequiredFrom(endDate, indexData, indexType);
  return {
    error: error.message,
    // Só reabre o diálogo de premissas quando a lacuna é no futuro (após o último dado)
    premisesRequiredFrom: requiredFrom ? requiredFrom.toISOString() : undefined,
    lastAvailableRate: indexData[indexData.length - 1]?.value ?? null,
    lastAvailableDate: indexData[indexData.length - 1]?.date?.toISOString() ?? null,
    missingRanges: error.intervalos.map(i => ({ start: i.inicio.toISOString(), end: i.fim.toISOString() })),
  };
}

/**
 * Data civil → ISO ao MEIO-DIA UTC ('2025-02-01T12:00:00.000Z'), construída dos componentes
 * locais (o motor trabalha com meia-noite local). Não muda de dia em nenhum fuso entre
 * UTC−11 e UTC+11 ao ser lida por `new Date(...)` com getters locais, e o formatador UTC
 * da interface mostra sempre o dia civil — o mesmo texto em qualquer aparelho/servidor.
 */
export function dataCivilIso(d: Date): string {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)).toISOString();
}
const iso = (v: any) => (v instanceof Date ? dataCivilIso(v) : v);

export function serializeResult(result: any) {
  const base = {
    ...result,
    startDate: iso(result.startDate),
    endDate: iso(result.endDate),
    projectionStartDate: iso(result.projectionStartDate),
    memoryRows: result.memoryRows?.map((row: any) => ({
      ...row,
      date: iso(row.date),
    })),
  };

  // Serialize DCF result
  if (result.dcfResult) {
    base.dcfResult = {
      ...result.dcfResult,
      referenceDate: iso(result.dcfResult.referenceDate),
      flows: result.dcfResult.flows.map((f: any) => ({
        ...f,
        date: iso(f.date),
      })),
      terminalValue: result.dcfResult.terminalValue
        ? {
            ...result.dcfResult.terminalValue,
            date: iso(result.dcfResult.terminalValue.date),
          }
        : undefined,
    };
  }

  // Serialize Full Flow result
  if (result.fullFlowResult) {
    base.fullFlowResult = {
      ...result.fullFlowResult,
      rows: result.fullFlowResult.rows.map((r: any) => ({
        ...r,
        date: iso(r.date),
      })),
    };
  }

  // Serialize Grace Period info
  if (result.gracePeriodInfo) {
    base.gracePeriodInfo = {
      ...result.gracePeriodInfo,
      endDate: iso(result.gracePeriodInfo.endDate),
    };
  }

  return base;
}


/** Resultado de `validarPayload`: corpo tipado ou resposta 400 pronta */
export function validarPayload(raw: unknown): { ok: true; body: CalculateRequest } | { ok: false; resposta: RespostaCalculo } {
  const parsed = calculateBodySchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first.path.join('.');
    return { ok: false, resposta: { status: 400, body: { error: `Payload inválido — ${path ? path + ': ' : ''}${first.message}` } } };
  }
  const excesso = excedeEventos(parsed.data as CalculateRequest);
  if (excesso) return { ok: false, resposta: { status: 400, body: { error: excesso } } };
  return { ok: true, body: parsed.data as CalculateRequest };
}

/** A tese precisa de série externa (índice) para calcular? */
export function dependeDeIndice(body: CalculateRequest): boolean {
  const tese = body.thesisType ?? ThesisType.CORRECAO_SIMPLES;
  if (tese === ThesisType.VALOR_PRESENTE || tese === ThesisType.FLUXO_COMPLETO) return false;
  return !!body.indexType && body.indexType !== IndexType.PREFIXADA;
}

/** Datas básicas (compartilhado). Lança DataInvalidaError. */
function validacaoBasica(body: CalculateRequest, thesis: ThesisType) {
  const needsEndDate = thesis !== ThesisType.FLUXO_COMPLETO && thesis !== ThesisType.VALOR_PRESENTE;
  if (!body.startDate || (needsEndDate && !body.endDate)) {
    return { erro: { status: 400, body: { error: 'startDate e endDate são obrigatórios' } } as RespostaCalculo };
  }
  const startDate = dataCivil(body.startDate, 'startDate');
  // endDate é opcional para VALOR_PRESENTE/FLUXO_COMPLETO (needsEndDate=false) — nesse
  // caso, sem endDate informado, usa startDate como placeholder em vez de Invalid Date.
  const endDate = body.endDate ? dataCivil(body.endDate, 'endDate') : new Date(startDate);
  return { startDate, endDate };
}

/**
 * Passos do POST /calcular que NÃO dependem de série externa: validação do payload e as teses
 * Valor Presente, Fluxo Completo e prefixada. Devolve `null` quando a tese precisa de índice
 * (o chamador busca os dados e usa `preparar`/`calcularComDados`).
 */
export function calcularSemIndice(raw: unknown): RespostaCalculo | null {
  const v = validarPayload(raw);
  if (!v.ok) return v.resposta;
  const body = v.body;
  try {
    const thesis = body.thesisType ?? ThesisType.CORRECAO_SIMPLES;
    const basica = validacaoBasica(body, thesis);
    if ('erro' in basica) return basica.erro as RespostaCalculo;
    const { startDate, endDate } = basica;
    const dados = tratarTeseSemIndice(body, thesis, startDate, endDate);
    if (dados) return dados;
    if (!body.initialAmount || !body.indexType) {
      return { status: 400, body: { error: 'initialAmount e indexType são obrigatórios' } };
    }
    if (body.indexType !== 'PREFIXADA') return null;
    return calcularComDados(body, [], undefined);
  } catch (error: any) {
    return respostaDeErro(error);
  }
}

/** Erros fora do cálculo: data inválida = 400; o resto = 500 (como o servidor) */
export function respostaDeErro(error: any): RespostaCalculo {
  if (error instanceof DataInvalidaError) return { status: 400, body: { error: error.message } };
  return { status: 500, body: { error: error.message || 'Erro interno no cálculo.' } };
}

/** Validações + datas para o fluxo com índice. Devolve resposta de erro ou o necessário para buscar dados. */
export function prepararComIndice(raw: unknown):
  | { resposta: RespostaCalculo }
  | { body: CalculateRequest; startDate: Date; endDate: Date } {
  const v = validarPayload(raw);
  if (!v.ok) return { resposta: v.resposta };
  const body = v.body;
  try {
    const thesis = body.thesisType ?? ThesisType.CORRECAO_SIMPLES;
    const basica = validacaoBasica(body, thesis);
    if ('erro' in basica) return { resposta: basica.erro as RespostaCalculo };
    if (!body.initialAmount || !body.indexType) {
      return { resposta: { status: 400, body: { error: 'initialAmount e indexType são obrigatórios' } } };
    }
    return { body, startDate: basica.startDate, endDate: basica.endDate };
  } catch (error: any) {
    return { resposta: respostaDeErro(error) };
  }
}

/** T2 (Valor Presente) e T4 (Fluxo Completo). Retorna null para as demais teses. */
function tratarTeseSemIndice(body: CalculateRequest, thesis: ThesisType, startDate: Date, endDate: Date): RespostaCalculo | null {
  // T2 – Valor Presente: não precisa de dados de índice
  if (thesis === ThesisType.VALOR_PRESENTE) {
    if (!body.cashFlows?.length) {
      return { status: 400, body: { error: 'cashFlows é obrigatório para Valor Presente.' } };
    }
    // taxa 0 é válida: só ausente/NaN é rejeitado
    if (!Number.isFinite(body.discountRate)) {
      return { status: 400, body: { error: 'discountRate é obrigatório para Valor Presente.' } };
    }

    const input: CalculationInput = {
      initialAmount: body.cashFlows.reduce((s, f) => s + f.amount, 0),
      startDate,
      endDate,
      indexType: body.indexType ?? IndexType.PREFIXADA,
      dayCountBasis: body.dayCountBasis ?? DayCountBasis.DC365,
      thesisType: ThesisType.VALOR_PRESENTE,
      cashFlows: body.cashFlows.map(f => ({
        id: f.id,
        date: dataCivil(f.date, 'cashFlows.date'),
        amount: f.amount,
        label: f.label,
      })),
      discountRate: body.discountRate,
      referenceDate: body.referenceDate ? dataCivil(body.referenceDate, 'referenceDate') : startDate,
      perpetuity: body.perpetuity,
      currency: body.currency ?? Currency.BRL,
    };

    let result;
    try {
      result = calculate(input);
    } catch (error: any) {
      // Regras de entrada do DCF (fluxo antes da referência, taxa ≤ crescimento…) são erro do pedido
      return { status: 400, body: { error: error.message || 'Parâmetros inválidos para Valor Presente.' } };
    }
    return { status: 200, body: serializeResult(result) };
  }

  // T4 – Fluxo Completo: não precisa de dados de índice externo
  if (thesis === ThesisType.FLUXO_COMPLETO) {
    if (!body.initialAmount || body.initialAmount <= 0) {
      return { status: 400, body: { error: 'initialAmount é obrigatório para Fluxo Completo.' } };
    }
    if (!body.numberOfPeriods) {
      return { status: 400, body: { error: 'numberOfPeriods é obrigatório para Fluxo Completo.' } };
    }
    if (!Number.isFinite(body.remunerationRate)) {
      return { status: 400, body: { error: 'remunerationRate é obrigatório para Fluxo Completo.' } };
    }
    if (!body.amortizationSystem) {
      return { status: 400, body: { error: 'amortizationSystem é obrigatório para Fluxo Completo.' } };
    }

    const input: CalculationInput = {
      initialAmount: body.initialAmount,
      startDate,
      endDate,
      indexType: body.indexType ?? IndexType.PREFIXADA,
      dayCountBasis: body.dayCountBasis ?? DayCountBasis.DC365,
      thesisType: ThesisType.FLUXO_COMPLETO,
      amortizationSystem: body.amortizationSystem,
      remunerationRate: body.remunerationRate,
      numberOfPeriods: body.numberOfPeriods,
      installmentPeriodicity: body.installmentPeriodicity,
      currency: body.currency ?? Currency.BRL,
      gracePeriod: body.gracePeriod
        ? { type: body.gracePeriod.type, endDate: dataCivil(body.gracePeriod.endDate, 'gracePeriod.endDate') }
        : undefined,
    };

    let result;
    try {
      result = calculate(input);
    } catch (error: any) {
      // Regras de entrada do cronograma (carência ≥ prazo, carência fora da periodicidade…) são erro do pedido
      return { status: 400, body: { error: error.message || 'Parâmetros inválidos para Fluxo Completo.' } };
    }
    return { status: 200, body: serializeResult(result) };
  }


  return null;
}

/**
 * T1/T3/T5: monta o input com os dados do índice já buscados e calcula.
 * Premissas futuras ausentes → 422; lacuna de dados → 422 (MissingIndexDataError).
 */
export function calcularComDados(body: CalculateRequest, indexData: any[], warning: string | undefined): RespostaCalculo {
  try {
    const thesis = body.thesisType ?? ThesisType.CORRECAO_SIMPLES;
    const startDate = dataCivil(body.startDate, 'startDate');
    const endDate = body.endDate ? dataCivil(body.endDate, 'endDate') : new Date(startDate);
    if (body.indexType !== 'PREFIXADA') {
      const premisesRequiredFrom = getPremisesRequiredFrom(endDate, indexData, body.indexType);
      if (premisesRequiredFrom && (!body.futurePremises || body.futurePremises.length === 0)) {
        return {
          status: 422,
          body: {
            error: 'Premissas futuras necessárias',
            premisesRequiredFrom: premisesRequiredFrom.toISOString(),
            lastAvailableRate: indexData[indexData.length - 1]?.value ?? null,
            lastAvailableDate: indexData[indexData.length - 1]?.date?.toISOString() ?? null,
            message: `Dados disponíveis até ${dataBrMensagem(indexData[indexData.length - 1]?.date) ?? 'N/A'}.`,
          },
        };
      }
    }
    const input: CalculationInput = {
      initialAmount: body.initialAmount,
      startDate,
      endDate,
      indexType: body.indexType,
      dayCountBasis: body.dayCountBasis ?? DayCountBasis.DC365,
      prefixedRate: body.prefixedRate,
      spread: normalizeSpread(body.spread),
      indexData,
      thesisType: thesis,
      currency: body.currency ?? Currency.BRL,
      amortizations: body.amortizations?.map(a => ({
        date: dataCivil(a.date, 'amortizations.date'),
        type: a.type as any,
        value: a.value,
        periodicity: a.periodicity as any,
        periodicEndDate: a.periodicEndDate ? dataCivil(a.periodicEndDate, 'amortizations.periodicEndDate') : undefined,
        isPeriodicPercentage: a.isPeriodicPercentage,
        direction: a.direction as any,
      })),
      futurePremises: body.futurePremises?.map(p => ({
        startDate: dataCivil(p.startDate, 'futurePremises.startDate'),
        endDate: dataCivil(p.endDate, 'futurePremises.endDate'),
        rate: p.rate,
      })),
      gracePeriod: body.gracePeriod
        ? { type: body.gracePeriod.type, endDate: dataCivil(body.gracePeriod.endDate, 'gracePeriod.endDate') }
        : undefined,
      interestType: body.interestType,
      simpleInterestBase: body.simpleInterestBase,
      interestRate: body.interestRate,
    };


    try {
      const result = calculate(input);
      return { status: 200, body: { ...serializeResult(result), warning } };
    } catch (error: any) {
      if (error instanceof MissingIndexDataError || error?.name === 'MissingIndexDataError') {
        return { status: 422, body: missingDataResponse(error, endDate, indexData, body.indexType) };
      }
      throw error;
    }
  } catch (error: any) {
    if (error instanceof DataInvalidaError) return respostaDeErro(error);
    return respostaDeErro(error);
  }
}

/** Conta os eventos após expandir periódicos (sem gerar a lista); mensagem pt-BR se passar do teto. */
function excedeEventos(body: CalculateRequest): string | null {
  let total = 0;
  for (const a of body.amortizations ?? []) {
    if (a.type !== 'PERIODIC' || !a.periodicEndDate) { total += 1; continue; }
    const ini = parseDataCivil(a.date, null);
    const fim = parseDataCivil(a.periodicEndDate, null);
    if (!ini || !fim || fim < ini) { total += 1; continue; }
    const passo = monthsPerPeriod((a.periodicity ?? 'MONTHLY') as PeriodicityType);
    const meses = (fim.getFullYear() - ini.getFullYear()) * 12 + (fim.getMonth() - ini.getMonth());
    total += Math.floor(meses / passo) + 1;
    if (total > LIMITES.maxEventos) return `${MSG_MAX_FLUXOS} As amortizações/aportes periódicos geram eventos demais; reduza o intervalo.`;
  }
  return total > LIMITES.maxEventos ? MSG_MAX_FLUXOS : null;
}
