/**
 * Retrato serializável do formulário da Calculadora: base do histórico local e do link de compartilhamento.
 * Só contém entradas do cálculo (nada pessoal). Dados vindos de fora (link) passam por `lerSnapshot` (zod).
 */
import { z } from 'zod';
import { semValor } from '@/lib/sinalValor';

/** Data civil real (ou vazia) entre 1900 e 2200: recusa 2025-02-30 e 0001-01-01. */
export function dataIsoReal(v: string): boolean {
  if (v === '') return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [a, me, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 1900 || a > 2200) return false;
  const dt = new Date(Date.UTC(a, me - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === me - 1 && dt.getUTCDate() === d;
}
const iso = z.string().refine(dataIsoReal, 'Data inválida');
const modo = z.enum(['aa', 'am']);
const grace = z.enum(['A', 'B', 'C', 'D']);
const period = z.enum(['ANNUAL', 'SEMIANNUAL', 'QUARTERLY', 'MONTHLY']);
// limites de domínio (alinhados ao core/UI: 600 parcelas, 2.000 lançamentos)
const num = z.number().finite().min(-1e15).max(1e15);
const taxaN = z.number().finite().min(-1e6).max(1e6);
const numOpc = taxaN.optional();
const linha = z.object({
  date: z.string().max(10).refine(dataIsoReal, 'Data inválida'),
  amount: z.union([z.string().max(40), z.number().finite()]),
  unit: z.enum(['R$', '%']).optional(),
});

export const snapshotSchema = z.object({
  thesis: z.enum(['CORRECAO_SIMPLES', 'CORRECAO_COM_CARENCIA', 'CORRECAO_COM_JUROS', 'VALOR_PRESENTE', 'FLUXO_COMPLETO']),
  indexType: z.enum(['CDI', 'SELIC_META', 'SELIC_OVER', 'IPCA', 'IGPM', 'INCC', 'INPC', 'IPCA_E', 'IPCA_15', 'IGP_DI', 'IPC_FIPE', 'TR', 'SOFR', 'PREFIXADA']),
  amount: num,
  startDate: iso,
  endDate: iso,
  basis: z.union([z.literal(252), z.literal(360), z.literal(365)]),
  spreadMode: z.enum(['none', 'percentage', 'additive']),
  spreadValue: taxaN,
  prefixedRate: taxaN,
  prefixedRateMode: modo,
  amortRows: z.array(linha).max(2000),
  premises: z.array(z.object({ id: z.string().max(40), startDate: iso, endDate: iso, rate: taxaN })).max(600),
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
  interestRate: taxaN,
  interestRateMode: modo,
  interestType: z.enum(['SIMPLES', 'COMPOSTA']),
  simpleInterestBase: z.enum(['ORIGINAL', 'CORRIGIDO']).optional(),
  amortizationSystem: z.enum(['SAC', 'PRICE', 'BULLET']),
  remunerationRate: numOpc,
  remunerationRateMode: modo,
  numberOfPeriods: z.number().int().min(0).max(600),
  installmentPeriodicity: period,
  hasGracePeriod: z.boolean(),
  ffGracePeriodType: grace,
  ffGracePeriodMonths: z.number().int().min(0).max(600),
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

/**
 * Projeção MÍNIMA por tese: só o que a tese usa no cálculo (o resto volta ao padrão). É o que vai no
 * link e o que a prévia mostra — campos de outras teses que ficaram preenchidos não vazam.
 */
export function projetarSnapshot(s: FormSnapshot): FormSnapshot {
  const p: FormSnapshot = { ...SNAPSHOT_PADRAO, thesis: s.thesis };
  const naoVazia = (l: { date: string; amount: string | number }) => !!l.date || !(l.amount === 0 || semValor(l.amount));
  if (s.thesis === 'VALOR_PRESENTE') {
    p.dcfRows = s.dcfRows.filter(naoVazia);
    p.discountRate = s.discountRate; p.discountRateMode = s.discountRateMode;
    p.startDate = s.startDate; p.referenceDate = s.referenceDate; p.basis = s.basis;
    p.hasPerpetuity = s.hasPerpetuity;
    if (s.hasPerpetuity) {
      p.perpGrowth = s.perpGrowth; p.perpGrowthMode = s.perpGrowthMode;
      p.perpPeriodicity = s.perpPeriodicity; p.perpBase = s.perpBase;
    }
    return p;
  }
  if (s.thesis === 'FLUXO_COMPLETO') {
    p.amount = s.amount; p.startDate = s.startDate; p.amortizationSystem = s.amortizationSystem;
    p.remunerationRate = s.remunerationRate; p.remunerationRateMode = s.remunerationRateMode;
    p.numberOfPeriods = s.numberOfPeriods; p.installmentPeriodicity = s.installmentPeriodicity;
    p.hasGracePeriod = s.hasGracePeriod;
    if (s.hasGracePeriod) { p.ffGracePeriodType = s.ffGracePeriodType; p.ffGracePeriodMonths = s.ffGracePeriodMonths; }
    return p;
  }
  p.indexType = s.indexType; p.amount = s.amount; p.startDate = s.startDate; p.endDate = s.endDate; p.basis = s.basis;
  p.spreadMode = s.spreadMode;
  if (s.spreadMode !== 'none') p.spreadValue = s.spreadValue;
  if (s.indexType === 'PREFIXADA') { p.prefixedRate = s.prefixedRate; p.prefixedRateMode = s.prefixedRateMode; }
  p.amortRows = s.amortRows.filter(naoVazia);
  p.premises = s.premises;
  if (s.thesis === 'CORRECAO_COM_CARENCIA') { p.gracePeriodType = s.gracePeriodType; p.gracePeriodEndDate = s.gracePeriodEndDate; }
  if (s.thesis === 'CORRECAO_COM_JUROS') { p.interestRate = s.interestRate; p.interestRateMode = s.interestRateMode; p.interestType = s.interestType; if (s.interestType === 'SIMPLES' && s.simpleInterestBase === 'CORRIGIDO') p.simpleInterestBase = 'CORRIGIDO'; }
  return p;
}
