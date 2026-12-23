import type { CalculationResult } from '@/lib/api';
import { fmtFator } from '@/lib/formatacao';

/** Fonte oficial de cada indexador (CLAUDE.md, "Fontes de Dados"). */
export const FONTE_INDICE: Record<string, string> = {
  CDI: 'BCB SGS 12',
  SELIC_META: 'BCB SGS 432',
  SELIC_OVER: 'BCB SGS 1178',
  IPCA: 'BCB SGS 433',
  IGPM: 'BCB SGS 189',
  INCC: 'BCB SGS 192',
  SOFR: 'FRED · SOFR (NY Fed)',
  PREFIXADA: 'taxa informada pelo usuário',
};

export interface LinhaMemorial { rotulo: string; valor: string }

/** Fórmula do fator por tese/indexador/base, em texto (a mesma convenção do motor de cálculo). */
export function formulaDe(r: Pick<CalculationResult, 'thesisType' | 'indexType' | 'dayCountBasis'>): string {
  if (r.thesisType === 'VALOR_PRESENTE') return 'VP = Σ FC_t ÷ (1 + taxa)^t';
  if (r.thesisType === 'FLUXO_COMPLETO') return 'parcela = amortização + juros do saldo (taxa do período)';
  switch (r.indexType) {
    case 'CDI': case 'SELIC_META': case 'SELIC_OVER':
      return r.dayCountBasis === 252
        ? 'fator_dia = (1 + taxa_a.a./100)^(1/252); fator = Π fator_dia'
        : `fator = Π (1 + taxa_a.a./100)^(dc/${r.dayCountBasis})`;
    case 'IPCA': case 'IGPM': case 'INCC':
      return 'fator = Π (1 + índice_mês/100)^(dias_usados/dias_do_mês)';
    case 'SOFR':
      return 'fator = Π (1 + SOFR/100 × n/360), n = dias corridos até a próxima publicação';
    case 'PREFIXADA':
      return `fator = (1 + taxa)^(${r.dayCountBasis === 252 ? 'du/252' : `dc/${r.dayCountBasis}`})`;
    default:
      return 'fator = Π fatores do período';
  }
}

/** Linhas do memorial auditável: fórmula, fonte, precisão e hora do cálculo (sem valores inventados). */
export function linhasMemorial(r: CalculationResult, calculadoEm: Date): LinhaMemorial[] {
  const linhas: LinhaMemorial[] = [{ rotulo: 'fórmula', valor: formulaDe(r) }];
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
