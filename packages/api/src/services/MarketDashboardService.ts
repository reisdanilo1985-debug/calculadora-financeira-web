const YahooFinance = require('yahoo-finance2').default;
import { fetchProxyConfig } from './marketdata/proxyAgent';
import logger from '../middleware/logger';

const yahooFinance = new YahooFinance({
  suppressNotices: ['yahooSurvey'],
  ...fetchProxyConfig(),
});

export interface MarketAsset {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
  type: 'price' | 'yield' | 'index';
}

const TICKERS: { symbol: string; name: string; type: MarketAsset['type'] }[] = [
  { symbol: '^BVSP',      name: 'Ibovespa',       type: 'index' },
  { symbol: '^GSPC',      name: 'S&P 500',         type: 'index' },
  { symbol: '^IXIC',      name: 'NASDAQ',          type: 'index' },
  { symbol: '^VIX',       name: 'VIX',             type: 'index' },
  { symbol: 'GC=F',       name: 'Ouro',            type: 'price' },
  { symbol: 'SI=F',       name: 'Prata',           type: 'price' },
  { symbol: 'CL=F',       name: 'Petróleo WTI',    type: 'price' },
  { symbol: 'BTC-USD',    name: 'Bitcoin',         type: 'price' },
  { symbol: 'BTC=F',      name: 'BTC Futuro CME',  type: 'price' },
  { symbol: 'ETH-USD',    name: 'Ethereum',        type: 'price' },
  { symbol: 'SOL-USD',    name: 'Solana',          type: 'price' },
  // Minério de ferro fica de fora: o TIO=F do Yahoo marcava US$ 161,91 em 22/12/2026,
  // com o 62% Fe a US$ 89,16 no mercado. Volta quando houver fonte que feche.
  { symbol: 'USDBRL=X',   name: 'USD/BRL',         type: 'price' },
  { symbol: 'DX-Y.NYB',   name: 'DXY',             type: 'index' },
  { symbol: '^TNX',       name: 'US 10Y',          type: 'yield' },
  { symbol: 'BR10YT=RR',  name: 'BR 10Y',          type: 'yield' },
  { symbol: 'JP10YT=RR',  name: 'JP 10Y',          type: 'yield' },
];

let cacheData: MarketAsset[] = [];
let cacheTimestamp = 0;
const CACHE_TTL_MS = 30 * 1000; // 30 segundos

/** Cotação sem negócio há mais tempo que isto não é "ao vivo": sai da faixa. Cobre feriado prolongado. */
export const MAX_IDADE_COTACAO_MS = 5 * 24 * 60 * 60 * 1000;

/** Preço positivo e negociado há pouco. Sem horário informado pela fonte, a cotação passa. */
export function cotacaoValida(quote: any, agora: number = Date.now()): boolean {
  if (!quote?.symbol || !(quote.regularMarketPrice > 0)) return false;
  if (quote.regularMarketTime == null) return true;
  const instante = new Date(quote.regularMarketTime).getTime();
  return !Number.isFinite(instante) || agora - instante <= MAX_IDADE_COTACAO_MS;
}

export async function getMarketPulse(): Promise<MarketAsset[]> {
  const now = Date.now();
  if (cacheData.length > 0 && now - cacheTimestamp < CACHE_TTL_MS) {
    return cacheData;
  }

  try {
    const symbols = TICKERS.map(t => t.symbol);
    
    // Chunk requests into groups of 5 to avoid Yahoo Finance batch array limits or partial failures
    const results: any[] = [];
    for (let i = 0; i < symbols.length; i += 5) {
      const chunk = symbols.slice(i, i + 5);
      try {
        const res = await yahooFinance.quote(chunk);
        if (res) {
          if (Array.isArray(res)) {
            results.push(...res.filter(r => r && r.symbol));
          } else if (res.symbol) {
            results.push(res);
          }
        }
      } catch (err) {
        logger.warn(`[MarketDashboard] Falha ao buscar chunk: ${chunk.join(', ')}`);
      }
    }

    const assets: MarketAsset[] = results
      .filter(quote => cotacaoValida(quote))
      .map((quote: any) => {
        const tickerInfo = TICKERS.find(t => t.symbol === quote.symbol);
        return {
          symbol: quote.symbol,
          name: tickerInfo?.name || quote.symbol,
          price: quote.regularMarketPrice || 0,
          change: quote.regularMarketChange || 0,
          changePercent: quote.regularMarketChangePercent || 0,
          currency: quote.currency || 'USD',
          type: tickerInfo?.type || 'price',
        };
      });

    const sortedAssets = TICKERS
      .map(t => assets.find(a => a.symbol === t.symbol) as MarketAsset)
      .filter(Boolean);

    cacheData = sortedAssets;
    cacheTimestamp = now;

    return sortedAssets;
  } catch (error: any) {
    logger.error(`Erro ao buscar pulse do mercado: ${error.message}`);
    return cacheData;
  }
}
