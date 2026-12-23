import axios from 'axios';
import { Currency, ExchangeRatePoint, ExchangeSummaryMetrics } from '@correcao/core';
import { proxyConfig } from './marketdata/proxyAgent';
import { atendePorFechamento, getFechamentos } from './FechamentoBcbService';
import logger from '../middleware/logger';

const SGS_SERIES: Partial<Record<Currency, number>> = {
  [Currency.USD]: 1,     // Dólar (Venda)
  [Currency.EUR]: 21619, // Euro (Venda)
  [Currency.JPY]: 21621, // Iene (Venda)
  [Currency.GBP]: 21623, // Libra (Venda)
  [Currency.CHF]: 21625, // Franco Suíço (Venda)
};

const BCB_BASE_URL = 'https://api.bcb.gov.br/dados/serie/bcdata.sgs';

/**
 * Datas de consulta são datas CIVIS representadas como Date local (as rotas
 * convertem "AAAA-MM-DD" por componentes, ao meio-dia) — por isso os
 * componentes locais. Nunca passar `new Date("AAAA-MM-DD")`: é meia-noite UTC
 * e, em America/Sao_Paulo, cai no dia anterior (F3-01).
 */
function componentesCivis(date: Date): { y: string; m: string; d: string } {
  return {
    y: String(date.getFullYear()),
    m: String(date.getMonth() + 1).padStart(2, '0'),
    d: String(date.getDate()).padStart(2, '0'),
  };
}

function formatDateSGS(date: Date): string {
  const { y, m, d } = componentesCivis(date);
  return `${d}/${m}/${y}`;
}

export interface CotacoesPeriodo {
  pontos: ExchangeRatePoint[];
  /** Nome da fonte consultada. */
  fonte: string;
  /** Preenchido quando a fonte falhou: "sem cotação no período" é lista vazia sem erro. */
  erro?: string;
}

/** Cotações de venda no período, com a fonte e o motivo quando a consulta falha. */
export async function consultarCotacoes(currency: Currency, startDate: Date, endDate: Date): Promise<CotacoesPeriodo> {
  if (currency === Currency.BRL) return { pontos: [], fonte: '' }; // 1 para 1

  const series = SGS_SERIES[currency];
  const fonte = series ? `BCB SGS ${series}` : 'BCB, boletim de fechamento';
  try {
    if (series) {
      const { data } = await axios.get(`${BCB_BASE_URL}.${series}/dados`, {
        params: { formato: 'json', dataInicial: formatDateSGS(startDate), dataFinal: formatDateSGS(endDate) },
        timeout: 15000,
        ...proxyConfig(),
      });
      return {
        fonte,
        pontos: data.map((item: any) => {
          const [day, month, year] = item.data.split('/');
          return { date: new Date(`${year}-${month}-${day}T12:00:00`), sellValue: parseFloat(item.valor) };
        }),
      };
    }
    if (!atendePorFechamento(currency)) return { pontos: [], fonte: '', erro: `Não há fonte de cotação para ${currency}.` };
    const dias = await getFechamentos(currency, startDate, endDate);
    return { fonte, pontos: dias.map(d => ({ date: new Date(`${d.dia}T12:00:00`), sellValue: d.venda })) };
  } catch (error: any) {
    // O SGS responde 404 quando não há valor no período (ex.: só fim de semana): não é falha da fonte
    if (error?.response?.status === 404 && series) return { pontos: [], fonte };
    logger.error(`Erro ao buscar câmbio para ${currency}: ${error.message}`);
    return { pontos: [], fonte, erro: `A fonte de ${currency} (${fonte}) não respondeu. Tente de novo em alguns minutos.` };
  }
}

export async function getExchangeRates(currency: Currency, startDate: Date, endDate: Date): Promise<ExchangeRatePoint[]> {
  return (await consultarCotacoes(currency, startDate, endDate)).pontos;
}

export async function getExchangeSummary(
  currency: Currency,
  startDate: Date,
  endDate: Date,
  rates?: ExchangeRatePoint[]
): Promise<ExchangeSummaryMetrics | null> {
  if (currency === Currency.BRL) return null;

  const data = rates || await getExchangeRates(currency, startDate, endDate);
  if (data.length === 0) return null;

  let sum = 0;
  let minRate = Number.MAX_VALUE;
  let maxRate = Number.MIN_VALUE;
  let minDate = data[0].date;
  let maxDate = data[0].date;

  for (const point of data) {
    sum += point.sellValue;
    if (point.sellValue < minRate) {
      minRate = point.sellValue;
      minDate = point.date;
    }
    if (point.sellValue > maxRate) {
      maxRate = point.sellValue;
      maxDate = point.date;
    }
  }

  const averageRate = sum / data.length;

  let crossRateUSD = undefined;
  if (currency !== Currency.USD) {
    const usdRates = await getExchangeRates(Currency.USD, startDate, endDate);
    if (usdRates.length > 0) {
      const usdAverage = usdRates.reduce((acc, p) => acc + p.sellValue, 0) / usdRates.length;
      crossRateUSD = averageRate / usdAverage;
    }
  }

  return {
    currency,
    periodStart: startDate,
    periodEnd: endDate,
    averageRate,
    minRate,
    minRateDate: minDate,
    maxRate,
    maxRateDate: maxDate,
    crossRateUSD
  };
}
