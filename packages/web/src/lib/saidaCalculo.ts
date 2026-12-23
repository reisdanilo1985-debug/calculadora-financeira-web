/** Formata valores de resultado pelo tipo declarado no cálculo (frações viram %). */
import type { Saida, TipoSaida } from '@/components/tesouraria/calcConfig';
import { fmtBRL, fmtInt, fmtNum, fmtPct } from '@/lib/formatacao';
import { exibirSeData } from '@/lib/utils';

export function formatarSaida(v: unknown, tipo: TipoSaida): string {
  if (typeof v !== 'number') return v == null ? '—' : exibirSeData(String(v));
  switch (tipo) {
    case 'moeda': return fmtBRL(v);
    // Taxa pequena (dia, mês) precisa das 4 casas; as demais, de 2.
    case 'pct': return fmtPct(v * 100, Math.abs(v) < 0.05 && v !== 0 ? 4 : 2);
    case 'fator': return fmtNum(v, 8);
    case 'inteiro': return fmtInt(v);
    case 'numero': return fmtNum(v, 4);
    default: return String(v);
  }
}

export const rotuloSaida = (saida: Saida, chave: string): string => saida[chave]?.[0] ?? chave;
