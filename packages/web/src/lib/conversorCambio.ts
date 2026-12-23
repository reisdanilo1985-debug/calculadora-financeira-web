import type { ExchangeRateData, LatestRate } from '@/lib/api';
import { fmtNum } from '@/lib/formatacao';

/** Conversão pela cotação de venda contra o real. Diz o que falta em vez de fingir que o valor não foi informado. */
export type Conversao =
  | { estado: 'sem-valor' }
  | { estado: 'sem-cotacao'; moedas: string[] }
  | { estado: 'ok'; valor: number; taxa: number; cotacoes: LatestRate[] };

export function converter(valor: number, de: string, para: string, cotacoes: LatestRate[]): Conversao {
  const de0 = cotacoes.find(c => c.currency === de), para0 = cotacoes.find(c => c.currency === para);
  const faltam = [...new Set([de, para])].filter(m => m !== 'BRL' && !cotacoes.some(c => c.currency === m));
  if (faltam.length) return { estado: 'sem-cotacao', moedas: faltam };
  if (!valor) return { estado: 'sem-valor' };
  const taxa = (de0?.rate ?? 1) / (para0?.rate ?? 1);
  const usadas = [de0, para0].filter((c): c is LatestRate => !!c);
  return { estado: 'ok', valor: valor * taxa, taxa, cotacoes: usadas.filter((c, i) => usadas.indexOf(c) === i) };
}

/** Iene não tem centavos; as demais saem com 2 a 4 casas. Sempre em pt-BR. */
export function fmtMoeda(valor: number, moeda: string): string {
  return moeda === 'JPY' ? fmtNum(valor, 0) : valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
}

/** Moedas pedidas que vieram sem nenhum ponto, com o motivo dado pela API. */
export function moedasSemDados(taxas: ExchangeRateData[]): string[] {
  return taxas
    .filter(t => t.data.length === 0)
    .map(t => t.erro ?? `${t.currency}: nenhuma cotação publicada no período.`);
}
