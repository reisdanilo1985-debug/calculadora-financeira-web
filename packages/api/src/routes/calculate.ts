/**
 * Rotas de cálculo — suporta Teses T1-T5 (Fase 1).
 *
 * Validação, datas civis, regras por tese e serialização vivem em @correcao/core
 * (CalculoPayload), o mesmo código que o app executa offline. Aqui fica só o que é do servidor:
 * HTTP e a busca dos dados de índice (BCB/FRED, com cache).
 */

import { Router, Request, Response } from 'express';
import {
  IndexType,
  getPremisesRequiredFrom,
  prepararComIndice,
  calcularSemIndice,
  calcularComDados,
  respostaDeErro,
  dataCivil,
  DataInvalidaError,
  normalizeSpread,
  missingDataResponse,
} from '@correcao/core';
import { getIndexDataWithCache } from '../services/BCBService';
import { getSOFRWithCache } from '../services/FREDService';
import logger from '../middleware/logger';

// Reexportados: compare.ts e testes importam daqui
export { dataCivil, DataInvalidaError, normalizeSpread, missingDataResponse };

export const calculateRouter = Router();

const MONTHLY_INDEXES = new Set<string>([IndexType.IPCA, IndexType.IGPM, IndexType.INCC]);

/**
 * Busca os dados do índice para o período. Além do intervalo pedido:
 * - SOFR: inclui a semana anterior, para que um início em dia sem publicação
 *   use a última taxa publicada antes dele;
 * - índices mensais: começa no dia 1 do mês inicial, onde o BCB data a
 *   variação do mês (um início no dia 15 excluiria a variação daquele mês).
 */
export async function fetchIndexData(
  indexType: IndexType,
  startDate: Date,
  endDate: Date
): Promise<{ data: any[]; warning?: string }> {
  if (indexType === IndexType.SOFR) {
    const from = new Date(startDate);
    from.setDate(from.getDate() - 7);
    return getSOFRWithCache(from, endDate);
  }
  if (indexType === IndexType.PREFIXADA) {
    return { data: [], fromCache: false } as any;
  }
  if (MONTHLY_INDEXES.has(indexType)) {
    return getIndexDataWithCache(indexType, new Date(startDate.getFullYear(), startDate.getMonth(), 1), endDate);
  }
  return getIndexDataWithCache(indexType, startDate, endDate);
}

calculateRouter.post('/', async (req: Request, res: Response) => {
  try {
    // Tudo que não depende de série externa (validação, VP, Fluxo Completo, prefixada) vem do core
    const local = calcularSemIndice(req.body);
    if (local) return res.status(local.status).json(local.body);

    const prep = prepararComIndice(req.body);
    if ('resposta' in prep) return res.status(prep.resposta.status).json(prep.resposta.body);
    const { body, startDate, endDate } = prep;

    const { data: indexData, warning } = await fetchIndexData(body.indexType as IndexType, startDate, endDate);

    logger.info(`Calculando ${body.indexType} [${body.thesisType ?? 'CORRECAO_SIMPLES'}] para ${body.initialAmount}`, {
      startDate: startDate.toISOString().slice(0, 10),
      endDate: endDate.toISOString().slice(0, 10),
    });

    const r = calcularComDados(body, indexData, warning);
    if (r.status >= 500) logger.error('Erro no cálculo:', r.body);
    return res.status(r.status).json(r.body);
  } catch (error: any) {
    const r = respostaDeErro(error);
    if (r.status >= 500) logger.error('Erro no cálculo:', error);
    return res.status(r.status).json(r.body);
  }
});

calculateRouter.get('/premissas-necessarias', async (req: Request, res: Response) => {
  const { indexType, endDate } = req.query;

  if (!indexType || !endDate) {
    return res.status(400).json({ error: 'indexType e endDate são obrigatórios' });
  }

  try {
    const end = new Date(endDate as string);
    const start = new Date('2000-01-01');

    const { data: indexData } = await fetchIndexData(
      indexType as IndexType,
      start,
      end
    );

    const requiredFrom = getPremisesRequiredFrom(end, indexData, indexType as string);

    return res.json({
      needsPremises: !!requiredFrom,
      premisesRequiredFrom: requiredFrom?.toISOString(),
      lastAvailableDate: indexData[indexData.length - 1]?.date?.toISOString(),
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});
