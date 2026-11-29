import type { CalculationResult } from '@/lib/api';
import { montarCronograma } from '@/lib/cronograma';
import { fmtBRL, fmtNum, fmtPct, fmtTaxa } from '@/lib/formatacao';
import { INDEX_LABELS, exibirSeData } from '@/lib/utils';

export interface ResumoResultado {
  /** Rótulo do número principal ("Valor corrigido", "VPL"…). */
  rotulo: string;
  /** Número principal já formatado ("R$ 114.836,69"). */
  valor: string;
  /** Indicadores secundários, em ordem de importância. */
  detalhes: string[];
  /** Linha única para lista/histórico. */
  linha: string;
}

const NOME_TESE: Record<string, string> = {
  CORRECAO_SIMPLES: 'Correção simples',
  CORRECAO_COM_CARENCIA: 'Correção c/ carência',
  CORRECAO_COM_JUROS: 'Correção c/ juros',
  VALOR_PRESENTE: 'Valor presente',
  FLUXO_COMPLETO: 'Fluxo completo',
};
export const nomeTese = (t?: string): string => NOME_TESE[t ?? 'CORRECAO_SIMPLES'] ?? String(t);

const periodo = (r: CalculationResult) => `${exibirSeData(r.startDate.slice(0, 10))} → ${exibirSeData(r.endDate.slice(0, 10))}`;

/** Resumo textual do resultado (histórico e compartilhamento): só números do próprio cálculo. */
export function resumirResultado(r: CalculationResult): ResumoResultado {
  const tese = r.thesisType ?? 'CORRECAO_SIMPLES';
  const moeda = r.currency === 'USD' ? 'USD' : 'BRL';
  if (tese === 'VALOR_PRESENTE' && r.dcfResult) {
    const d = r.dcfResult;
    const temSaida = d.flows.some(f => f.nominalAmount < 0);
    const detalhes = [`taxa ${fmtTaxa(d.discountRate)} a.a.`, ...(d.irr != null ? [`TIR ${fmtTaxa(d.irr)} a.a.`] : [])];
    const valor = fmtBRL(d.totalPV, moeda);
    const rotulo = temSaida ? 'VPL' : 'Valor presente';
    return { rotulo, valor, detalhes, linha: [`${rotulo} ${valor}`, ...detalhes].join(' · ') };
  }
  if (tese === 'FLUXO_COMPLETO' && r.fullFlowResult) {
    const c = montarCronograma(r.fullFlowResult);
    const detalhes = [`principal ${fmtBRL(c.principal, moeda)}`, `juros ${fmtBRL(c.totalJuros, moeda)}`, r.fullFlowResult.amortizationSystem];
    const valor = fmtBRL(c.totalPago, moeda);
    return { rotulo: 'Total pago', valor, detalhes, linha: [`Total pago ${valor}`, ...detalhes].join(' · ') };
  }
  const idx = INDEX_LABELS[r.indexType] ?? r.indexType;
  const detalhes = [`${fmtPct(r.variationPercent, 4, { sinal: true })}`, `fator ${fmtNum(r.accumulatedFactor, 9)}`, idx, periodo(r)];
  const valor = fmtBRL(r.finalAmount, moeda);
  return { rotulo: 'Valor corrigido', valor, detalhes, linha: [valor, ...detalhes].join(' · ') };
}
