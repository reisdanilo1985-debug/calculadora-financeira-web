import { semValor } from '@/lib/sinalValor';
import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { fmtFator, fmtPct, fmtTaxa } from '@/lib/formatacao';
import { INDEX_LABELS, exibirSeData, formatCurrency } from '@/lib/utils';

/** "110% do CDI", "IPCA + 6% a.a.", "12,5% a.a.": o que corrigiu o valor. */
export function descreverIndice(r: Pick<CalculationResult, 'indexType'>, s?: FormSnapshot): string {
  const nome = INDEX_LABELS[r.indexType] ?? r.indexType;
  if (r.indexType === 'PREFIXADA') return s?.prefixedRate ? `${fmtTaxa(s.prefixedRate)} ${s.prefixedRateMode === 'am' ? 'a.m.' : 'a.a.'}` : nome;
  if (s?.spreadMode === 'percentage') return `${fmtTaxa(s.spreadValue)} do ${nome}`;
  if (s?.spreadMode === 'additive' && s.spreadValue) return `${nome} ${s.spreadValue < 0 ? '−' : '+'} ${fmtTaxa(Math.abs(s.spreadValue))} a.a.`;
  return nome;
}

/** Texto do botão "Copiar": valor, período, índice, fator e variação, uma informação por linha. */
export function textoCopiar(r: CalculationResult, s?: FormSnapshot): string {
  return [
    `Valor corrigido: ${formatCurrency(r.finalAmount, r.currency)}`,
    `Valor original: ${formatCurrency(r.initialAmount, r.currency)}`,
    `Período: ${exibirSeData(r.startDate.slice(0, 10))} a ${exibirSeData(r.endDate.slice(0, 10))}`,
    `Índice: ${descreverIndice(r, s)}`,
    `Fator: ${fmtFator(r.accumulatedFactor, 8)}`,
    `Variação: ${fmtPct(r.variationPercent, 4, { sinal: true })}`,
  ].join('\n');
}

const mesAno = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const mesAnterior = (iso: string) => {
  const d = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 2, 1);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/**
 * Como refazer o mesmo cálculo na Calculadora do Cidadão do Bacen; null quando ela não o faz
 * (spread, amortização, premissa futura, mês quebrado, outras teses). Só o que foi conferido
 * contra impressões do Bacen: CDI e Selic por data, IPCA e IGP-M por mês cheio, Price mensal.
 */
export function comoConferirNoBacen(r: CalculationResult, s?: FormSnapshot): string | null {
  if (!s || r.hasProjections) return null;
  if (s.thesis === 'FLUXO_COMPLETO') {
    if (s.amortizationSystem !== 'PRICE' || s.hasGracePeriod || s.installmentPeriodicity !== 'MONTHLY' || s.remunerationRateMode !== 'am') return null;
    return `Financiamento com prestações fixas: ${s.numberOfPeriods} meses, ${fmtTaxa(s.remunerationRate ?? 0)} ao mês. O Bacen soma as prestações já arredondadas, então o total pode diferir em centavos.`;
  }
  if (s.thesis !== 'CORRECAO_SIMPLES' || s.spreadMode === 'additive' || s.amortRows.some(l => l.date || !semValor(l.amount))) return null;
  const cheio = s.spreadMode === 'none' || s.spreadValue === 100;
  const ini = s.startDate, fim = s.endDate;
  const obs = r.initialAmount >= 1_000_000 ? ' Em valores altos pode haver diferença de centavos: lá o fator tem 8 casas.' : '';
  if ((r.indexType === 'CDI' || r.indexType === 'SELIC_OVER') && cheio) {
    return `Correção pel${r.indexType === 'CDI' ? 'o CDI' : 'a Selic'}: de ${exibirSeData(ini)} a ${exibirSeData(fim)}${r.indexType === 'CDI' ? ', 100% do CDI' : ''}.${obs}`;
  }
  if (['IPCA', 'IGPM', 'INPC', 'IPCA_E', 'IGP_DI', 'IPC_FIPE'].includes(r.indexType) && cheio && ini.endsWith('-01') && fim.endsWith('-01') && ini < fim) {
    return `Correção de valores por índice de preços, ${INDEX_LABELS[r.indexType]}: de ${mesAno(ini)} a ${mesAnterior(fim)}.${obs}`;
  }
  return null;
}
