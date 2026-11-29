import { hojeISO } from './datas';

/** Trecho mínimo do resultado usado para nomear o arquivo exportado. */
export interface ResultadoParaNome {
  thesisType?: string;
  indexType?: string;
  fullFlowResult?: { amortizationSystem?: string };
}

/** "SELIC_META" → "selic-meta" (minúsculas, sem acento/espaço, só [a-z0-9-]). */
export function slugArquivo(texto: string): string {
  return texto
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Nome do arquivo exportado, por tese/tipo (data local, AAAA-MM-DD):
 *   Fluxo Completo  → fluxo-price_2026-11-28.pdf · fluxo-sac_… · fluxo-bullet_…
 *   Valor Presente  → valor-presente_…
 *   Correção (CDI…) → correcao-cdi_… (carência: correcao-carencia-cdi_…, juros: correcao-juros-cdi_…)
 */
export function nomeArquivoExport(r: ResultadoParaNome, ext: 'pdf' | 'xlsx', data: string = hojeISO()): string {
  let base: string;
  switch (r.thesisType) {
    case 'FLUXO_COMPLETO':
      base = `fluxo-${slugArquivo(r.fullFlowResult?.amortizationSystem ?? 'cronograma') || 'cronograma'}`;
      break;
    case 'VALOR_PRESENTE':
      base = 'valor-presente';
      break;
    default: {
      const idx = slugArquivo(r.indexType ?? '') || 'indice';
      const tese = r.thesisType === 'CORRECAO_COM_CARENCIA' ? 'correcao-carencia'
        : r.thesisType === 'CORRECAO_COM_JUROS' ? 'correcao-juros'
        : 'correcao';
      base = `${tese}-${idx}`;
    }
  }
  return `${base}_${data}.${ext}`;
}
