import { fmtNum, fmtPct, fmtFator, fmtInt, fmtAnos, fmtTaxaNum } from '@/lib/formatacao';
import { SIMBOLO, type Celula, type Indicador, type Moeda, type TipoValor } from './modelo';

const dois = (n: number) => String(n).padStart(2, '0');
export const dataBR = (d: Date): string => `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;

/** Célula de tabela em texto pt-BR (PDF). O símbolo da moeda fica no cabeçalho da coluna. */
export function textoCelula(v: Celula, tipo: TipoValor): string {
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return dataBR(v);
  if (typeof v === 'string') return v;
  switch (tipo) {
    case 'moeda': return fmtNum(v, 2);
    case 'taxa': return fmtTaxaNum(v);
    case 'pct': return fmtPct(v, 4);
    case 'fator': return fmtFator(v, 8);
    case 'inteiro': return fmtInt(v);
    case 'anos': return fmtNum(v, 4);
    default: return String(v);
  }
}

/** Indicador (KPI) em texto, com símbolo e unidade. */
export function textoIndicador(i: Indicador, moeda: Moeda): string {
  if (i.valor === null) return '—';
  if (typeof i.valor === 'string') return i.valor;
  if (i.tipo === 'moeda') return `${i.valor < 0 ? '-' : ''}${SIMBOLO[moeda]} ${fmtNum(Math.abs(i.valor), 2)}`;
  if (i.tipo === 'anos') return fmtAnos(i.valor);
  if (i.tipo === 'fator') return fmtFator(i.valor, 6);
  return textoCelula(i.valor, i.tipo);
}
