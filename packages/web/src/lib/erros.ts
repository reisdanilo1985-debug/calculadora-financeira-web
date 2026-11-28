import axios from 'axios';

/**
 * Mensagem de erro legível em pt-BR para falhas de chamadas à API.
 * Nunca expõe texto técnico ("Network Error", "timeout of 30000ms exceeded", stack).
 */
export function mensagemErro(err: unknown, fallback = 'Não foi possível calcular. Tente novamente.'): string {
  if (axios.isAxiosError(err)) {
    if (err.code === 'ERR_CANCELED') return '';
    if (!err.response) {
      if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message)) {
        return 'O servidor demorou para responder. Tente novamente em instantes.';
      }
      return 'Sem conexão. Este cálculo precisa de internet.';
    }
    const status = err.response.status;
    if (status >= 500) return 'O servidor teve um problema. Tente novamente em instantes.';
    const dado = err.response.data as { error?: unknown } | undefined;
    const msg = typeof dado?.error === 'string' ? dado.error.trim() : '';
    if (status === 429) return 'Muitas tentativas seguidas. Aguarde um instante e tente de novo.';
    if (msg && !/^(request failed|network error)/i.test(msg)) return msg;
    return 'Os dados informados não foram aceitos. Confira os campos e tente novamente.';
  }
  if (err instanceof Error && err.message && !/network error|failed to fetch/i.test(err.message)) return err.message;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'Sem conexão. Este cálculo precisa de internet.';
  return fallback;
}
