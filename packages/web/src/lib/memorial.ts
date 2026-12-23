import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { fmtFator, fmtTaxa } from '@/lib/formatacao';
import { ehMensal } from '@/lib/indices';

/** Fonte oficial de cada indexador (CLAUDE.md, "Fontes de Dados"). */
export const FONTE_INDICE: Record<string, string> = {
  CDI: 'BCB SGS 12',
  SELIC_META: 'BCB SGS 432',
  SELIC_OVER: 'BCB SGS 11',
  IPCA: 'BCB SGS 433',
  IGPM: 'BCB SGS 28655',
  INCC: 'BCB SGS 192',
  INPC: 'BCB SGS 188',
  IPCA_E: 'BCB SGS 10764',
  IPCA_15: 'BCB SGS 7478',
  IGP_DI: 'BCB SGS 190',
  IPC_FIPE: 'BCB SGS 193',
  TR: 'BCB SGS 7811',
  SOFR: 'FRED · SOFR (NY Fed)',
  PREFIXADA: 'taxa informada pelo usuário',
};

export interface LinhaMemorial { rotulo: string; valor: string }

/** Entradas que entram na conta e não vêm no resultado da API. */
export type EntradasFormula = Pick<FormSnapshot, 'spreadMode' | 'spreadValue' | 'interestRate' | 'interestRateMode' | 'interestType' | 'simpleInterestBase' | 'gracePeriodType' | 'gracePeriodEndDate'>;

/**
 * Fórmula do fator por tese/indexador/base, com o percentual do índice, o spread e os juros informados:
 * quem refizer a conta pelo texto tem de chegar ao fator da memória (a mesma convenção do motor de cálculo).
 */
export function formulaDe(r: Pick<CalculationResult, 'thesisType' | 'indexType' | 'dayCountBasis'>, e?: EntradasFormula): string {
  if (r.thesisType === 'VALOR_PRESENTE') return 'VP = Σ FC_t ÷ (1 + taxa)^t';
  if (r.thesisType === 'FLUXO_COMPLETO') return 'parcela = amortização + juros do saldo (taxa do período)';
  return [formulaIndice(r, e), formulaJuros(r, e), formulaCarencia(r, e)].filter(Boolean).join('; ');
}

function formulaIndice(r: Pick<CalculationResult, 'indexType' | 'dayCountBasis'>, e?: EntradasFormula): string {
  const pct = e?.spreadMode === 'percentage' ? fmtTaxa(e.spreadValue) : null;
  const mais = e?.spreadMode === 'additive' ? fmtTaxa(e.spreadValue) : null;
  if (ehMensal(r.indexType)) {
    const base = r.dayCountBasis === 360 ? 360 : 365;
    return `fator = Π (1 + índice_mês/100${pct ? ` × ${pct}` : ''})^(dias_usados/dias_do_mês)${mais ? ` × (1 + ${mais})^(dc/${base})` : ''}`;
  }
  switch (r.indexType) {
    case 'CDI': case 'SELIC_META': case 'SELIC_OVER': {
      const dia = '(1 + taxa_a.a./100)^(1/252)';
      const comSpread = pct ? `1 + [${dia} − 1] × ${pct}` : mais ? `${dia} × (1 + ${mais})^(1/252)` : dia;
      return `fator_dia = ${comSpread}; fator = Π fator_dia`;
    }
    case 'SOFR':
      return `fator = Π (1 + ${pct ? `SOFR/100 × ${pct}` : mais ? `(SOFR/100 + ${mais})` : 'SOFR/100'} × n/360), n = dias corridos até a próxima publicação`;
    case 'PREFIXADA':
      return `fator = (1 + taxa)^(${r.dayCountBasis === 252 ? 'du/252' : `dc/${r.dayCountBasis}`})`;
    default:
      return 'fator = Π fatores do período';
  }
}

function formulaJuros(r: Pick<CalculationResult, 'thesisType' | 'dayCountBasis'>, e?: EntradasFormula): string {
  if (r.thesisType !== 'CORRECAO_COM_JUROS' || !e?.interestRate) return '';
  const t = r.dayCountBasis === 252 ? 'du/252' : `dc/${r.dayCountBasis}`;
  // Taxa ao mês é convertida para a taxa anual equivalente antes do cálculo
  const anual = e.interestRateMode === 'am' ? (Math.pow(1 + e.interestRate / 100, 12) - 1) * 100 : e.interestRate;
  return e.interestType === 'SIMPLES'
    ? `saldo = principal corrigido + principal${e.simpleInterestBase === 'CORRIGIDO' ? ' corrigido' : ''} × ${fmtTaxa(anual)} × ${t}`
    : `saldo = principal corrigido × (1 + ${fmtTaxa(anual)})^(${t})`;
}

function formulaCarencia(r: Pick<CalculationResult, 'thesisType'>, e?: EntradasFormula): string {
  if (r.thesisType !== 'CORRECAO_COM_CARENCIA' || !e?.gracePeriodEndDate || !'BC'.includes(e.gracePeriodType)) return '';
  const fim = e.gracePeriodEndDate.split('-').reverse().join('/');
  return `saldo parado até ${fim}, com os juros da carência ${e.gracePeriodType === 'B' ? 'diferidos, sem render e fora do valor final' : 'pagos à parte'}`;
}

/** Linhas do memorial auditável: fórmula, fonte, precisão e hora do cálculo (sem valores inventados). */
export function linhasMemorial(r: CalculationResult, calculadoEm: Date, entradas?: EntradasFormula): LinhaMemorial[] {
  const linhas: LinhaMemorial[] = [{ rotulo: 'fórmula', valor: formulaDe(r, entradas) }];
  const primeira = r.memoryRows?.[0];
  if (primeira && r.thesisType !== 'VALOR_PRESENTE' && r.thesisType !== 'FLUXO_COMPLETO') {
    linhas.push({ rotulo: 'fator (1ª linha)', valor: fmtFator(primeira.dailyFactor, 8) });
  }
  if (r.thesisType !== 'VALOR_PRESENTE' && r.thesisType !== 'FLUXO_COMPLETO') {
    linhas.push({ rotulo: 'Π fatores', valor: fmtFator(r.accumulatedFactor, 9) });
  }
  linhas.push({ rotulo: 'precisão', valor: 'decimal.js · ≥ 10 casas' });
  // Valor presente e fluxo completo não usam índice: a taxa é a digitada, qualquer que seja o indexador do formulário.
  const semIndice = r.thesisType === 'VALOR_PRESENTE' || r.thesisType === 'FLUXO_COMPLETO';
  linhas.push({ rotulo: 'fonte', valor: semIndice ? FONTE_INDICE.PREFIXADA : FONTE_INDICE[r.indexType] ?? r.indexType });
  linhas.push({ rotulo: 'calculado em', valor: calculadoEm.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' }) });
  return linhas;
}
