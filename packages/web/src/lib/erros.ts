import axios from 'axios';

export const MSG_SEM_INTERNET = 'Você está sem internet. Esta consulta precisa de conexão.';
export const MSG_REDE =
  'Não consegui falar com o servidor de dados. Verifique sua conexão e tente de novo. Se estiver testando em um endereço de preview, o servidor pode não ter liberado este endereço.';
export const MSG_ORIGEM =
  'Este endereço do app não está autorizado a usar o servidor de dados. Use o endereço oficial do app ou peça ao administrador para liberar este endereço.';
export const MSG_TIMEOUT = 'O servidor demorou para responder (pode estar iniciando). Aguarde alguns segundos e tente de novo.';
export const MSG_429 = 'Muitas consultas seguidas. Aguarde alguns minutos.';
export const MSG_5XX = 'O servidor de dados teve um problema. Tente novamente em instantes.';
export const MSG_4XX = 'Os dados informados não foram aceitos. Confira os campos e tente novamente.';

const TECNICA = /^(request failed|network error|timeout of|failed to fetch|load failed|axioserror)/i;

/**
 * Tradutor central de erros de rede/HTTP (todos os painéis que chamam a API) para pt-BR.
 * Nunca expõe texto técnico ("Network Error", "Request failed with status code", stack).
 * Retorna '' quando a requisição foi cancelada de propósito.
 */
export function mensagemErro(err: unknown, fallback = 'Não foi possível concluir a consulta. Tente novamente.'): string {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (axios.isAxiosError(err)) {
    if (err.code === 'ERR_CANCELED') return '';
    if (!err.response) {
      if (offline) return MSG_SEM_INTERNET;
      if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT' || /timeout/i.test(err.message)) return MSG_TIMEOUT;
      return MSG_REDE;
    }
    const status = err.response.status;
    const dado = err.response.data as { error?: unknown } | undefined;
    const msg = typeof dado?.error === 'string' ? dado.error.trim() : '';
    if (status === 403 && /origem n[aã]o permitida/i.test(msg)) return MSG_ORIGEM;
    if (status === 429) return MSG_429;
    if (status >= 500) return MSG_5XX;
    if (msg && !TECNICA.test(msg)) return msg;
    return MSG_4XX;
  }
  if (err instanceof Error && err.message && !TECNICA.test(err.message)) return err.message;
  if (offline) return MSG_SEM_INTERNET;
  return fallback;
}
