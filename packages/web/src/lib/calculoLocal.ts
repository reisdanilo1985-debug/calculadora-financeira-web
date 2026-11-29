/**
 * Cálculo no próprio aparelho (offline). Usa o MESMO código do servidor: `calcularSemIndice`
 * (@correcao/core/CalculoPayload), que valida o payload, lê datas civis, aplica as regras de entrada
 * de cada tese e serializa a resposta. A resposta passa por JSON (como no fio) para ter o mesmo
 * formato: datas em ISO, `undefined` omitido, NaN → null.
 *
 * Só teses que não dependem de série externa: Valor Presente/TIR (DCF), Fluxo Completo
 * (Price, SAC, Bullet) e correção prefixada.
 */

import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import type { CalculationRequest, CalculationResult } from './api';

/** A tese dispensa índice (BCB/FRED)? Mesma regra de `dependeDeIndice` do core (testada em paridade). */
export function podeCalcularLocal(req: Pick<CalculationRequest, 'thesisType' | 'indexType'>): boolean {
  if (req.thesisType === 'VALOR_PRESENTE' || req.thesisType === 'FLUXO_COMPLETO') return true;
  return req.indexType === 'PREFIXADA';
}

/** Resposta (status + corpo) idêntica à da rota POST /api/calcular. */
export async function calcularLocalResposta(req: unknown): Promise<{ status: number; body: any } | null> {
  const { calcularSemIndice } = await import('@correcao/core');
  const r = calcularSemIndice(req);
  if (!r) return null;
  return { status: r.status, body: JSON.parse(JSON.stringify(r.body)) };
}

/** Calcula no aparelho. Erros chegam como AxiosError com `response`, para o tratamento de erro ser o mesmo da rede. */
export async function calcularLocal(req: CalculationRequest): Promise<CalculationResult> {
  // Observável pelos testes E2E (o payload deixou de passar pela rede nestas teses)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('calculo:local', { detail: req }));
  const r = await calcularLocalResposta(req);
  if (!r) throw new Error('Este cálculo precisa de internet (depende de índice oficial).');
  if (r.status !== 200) {
    const config = { headers: {} } as InternalAxiosRequestConfig;
    const response = { status: r.status, statusText: '', data: r.body, headers: {}, config } as AxiosResponse;
    throw new AxiosError(`Request failed with status code ${r.status}`, r.status >= 500 ? 'ERR_BAD_RESPONSE' : 'ERR_BAD_REQUEST', config, null, response);
  }
  return r.body as CalculationResult;
}
