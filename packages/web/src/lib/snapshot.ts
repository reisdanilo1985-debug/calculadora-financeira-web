/**
 * Retrato serializável do formulário da Calculadora: base do histórico local e do link de compartilhamento.
 * Só contém entradas do cálculo (nada pessoal). Dados vindos de fora (link) passam por `lerSnapshot` (zod).
 */
import { z } from 'zod';

const iso = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/);
const modo = z.enum(['aa', 'am']);
const grace = z.enum(['A', 'B', 'C', 'D']);
const period = z.enum(['ANNUAL', 'SEMIANNUAL', 'QUARTERLY', 'MONTHLY']);
const num = z.number().finite();
const numOpc = z.number().finite().optional();
const linha = z.object({
  date: z.string().max(10),
  amount: z.union([z.string().max(40), z.number().finite()]),
  unit: z.enum(['R$', '%']).optional(),
});

export const snapshotSchema = z.object({
  thesis: z.enum(['CORRECAO_SIMPLES', 'CORRECAO_COM_CARENCIA', 'CORRECAO_COM_JUROS', 'VALOR_PRESENTE', 'FLUXO_COMPLETO']),
  indexType: z.enum(['CDI', 'SELIC_META', 'SELIC_OVER', 'IPCA', 'IGPM', 'INCC', 'SOFR', 'PREFIXADA']),
  amount: num,
  startDate: iso,
  endDate: iso,
  basis: z.union([z.literal(252), z.literal(360), z.literal(365)]),
  spreadMode: z.enum(['none', 'percentage', 'additive']),
  spreadValue: num,
  prefixedRate: num,
  prefixedRateMode: modo,
  amortRows: z.array(linha).max(2000),
  premises: z.array(z.object({ id: z.string().max(40), startDate: iso, endDate: iso, rate: num })).max(200),
  dcfRows: z.array(linha).max(2000),
  discountRate: numOpc,
  discountRateMode: modo,
  referenceDate: iso,
  hasPerpetuity: z.boolean(),
  perpGrowth: numOpc,
  perpGrowthMode: modo,
  perpPeriodicity: period,
  perpBase: z.string().max(40),
  gracePeriodType: grace,
  gracePeriodEndDate: iso,
  interestRate: num,
  interestRateMode: modo,
  interestType: z.enum(['SIMPLES', 'COMPOSTA']),
  amortizationSystem: z.enum(['SAC', 'PRICE', 'BULLET']),
  remunerationRate: numOpc,
  remunerationRateMode: modo,
  numberOfPeriods: z.number().int().min(0).max(1200),
  installmentPeriodicity: period,
  hasGracePeriod: z.boolean(),
  ffGracePeriodType: grace,
  ffGracePeriodMonths: z.number().int().min(0).max(1200),
});

export type FormSnapshot = z.infer<typeof snapshotSchema>;

/** Lê um retrato de dado não confiável (link, IndexedDB antigo): devolve null se inválido. */
export function lerSnapshot(bruto: unknown): FormSnapshot | null {
  const r = snapshotSchema.safeParse(bruto);
  return r.success ? r.data : null;
}

/** Campos de data/valor mínimos para considerar o retrato "calculável" (evita abrir link vazio). */
export function snapshotCompleto(s: FormSnapshot): boolean {
  if (s.thesis === 'VALOR_PRESENTE') return s.dcfRows.length > 0 && s.discountRate !== undefined;
  if (s.thesis === 'FLUXO_COMPLETO') return s.amount > 0 && !!s.startDate && s.remunerationRate !== undefined && s.numberOfPeriods > 0;
  return s.amount > 0 && !!s.startDate && !!s.endDate;
}

/** Valores iniciais do formulário (os mesmos de "Limpar"). */
export const SNAPSHOT_PADRAO: FormSnapshot = {
  thesis: 'CORRECAO_SIMPLES',
  indexType: 'CDI',
  amount: 0,
  startDate: '',
  endDate: '',
  basis: 252,
  spreadMode: 'none',
  spreadValue: 0,
  prefixedRate: 0,
  prefixedRateMode: 'aa',
  amortRows: [{ date: '', amount: '', unit: 'R$' }, { date: '', amount: '', unit: 'R$' }],
  premises: [],
  dcfRows: [{ date: '', amount: '' }, { date: '', amount: '' }],
  discountRate: undefined,
  discountRateMode: 'aa',
  referenceDate: '',
  hasPerpetuity: false,
  perpGrowth: undefined,
  perpGrowthMode: 'aa',
  perpPeriodicity: 'ANNUAL',
  perpBase: '',
  gracePeriodType: 'A',
  gracePeriodEndDate: '',
  interestRate: 0,
  interestRateMode: 'aa',
  interestType: 'COMPOSTA',
  amortizationSystem: 'SAC',
  remunerationRate: undefined,
  remunerationRateMode: 'aa',
  numberOfPeriods: 12,
  installmentPeriodicity: 'MONTHLY',
  hasGracePeriod: false,
  ffGracePeriodType: 'A',
  ffGracePeriodMonths: 0,
};
