import { describe, it, expect, afterEach, vi } from 'vitest';
import { AxiosError } from 'axios';
import { mensagemErro, MSG_REDE, MSG_SEM_INTERNET, MSG_ORIGEM, MSG_TIMEOUT, MSG_429, MSG_5XX, MSG_4XX } from '@/lib/erros';
import { mensagemErroAdmin } from '@/lib/adminToken';

const resp = (status: number, data: unknown) =>
  new AxiosError('Request failed with status code ' + status, 'ERR_BAD_REQUEST', undefined, undefined, { status, data, statusText: '', headers: {}, config: {} as never });

afterEach(() => vi.unstubAllGlobals());

describe('mensagemErro (tradutor central)', () => {
  it('sem resposta (Network Error / ERR_NETWORK) → mensagem de rede com dica de preview', () => {
    const m = mensagemErro(new AxiosError('Network Error', 'ERR_NETWORK'));
    expect(m).toBe(MSG_REDE);
    expect(m).toMatch(/endereço de preview/);
  });
  it('offline → sem internet', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(mensagemErro(new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(MSG_SEM_INTERNET);
    expect(mensagemErro(new Error('Failed to fetch'))).toBe(MSG_SEM_INTERNET);
  });
  it('403 "Origem não permitida" → origem não autorizada', () => {
    expect(mensagemErro(resp(403, { error: 'Origem não permitida' }))).toBe(MSG_ORIGEM);
  });
  it('403 com outra mensagem do servidor → mostra a do servidor', () => {
    expect(mensagemErro(resp(403, { error: 'Token inválido.' }))).toBe('Token inválido.');
  });
  it('timeout (ECONNABORTED, ETIMEDOUT, texto timeout)', () => {
    expect(mensagemErro(new AxiosError('timeout of 30000ms exceeded', 'ECONNABORTED'))).toBe(MSG_TIMEOUT);
    expect(mensagemErro(new AxiosError('x', 'ETIMEDOUT'))).toBe(MSG_TIMEOUT);
    expect(mensagemErro(new AxiosError('timeout of 30000ms exceeded'))).toBe(MSG_TIMEOUT);
  });
  it('429', () => expect(mensagemErro(resp(429, { error: 'Too many' }))).toBe(MSG_429));
  it('5xx', () => {
    for (const s of [500, 502, 503]) expect(mensagemErro(resp(s, { error: 'boom' }))).toBe(MSG_5XX);
  });
  it('4xx com mensagem do servidor', () => expect(mensagemErro(resp(400, { error: 'Taxa inválida.' }))).toBe('Taxa inválida.'));
  it('4xx sem mensagem ou com texto técnico', () => {
    expect(mensagemErro(resp(400, {}))).toBe(MSG_4XX);
    expect(mensagemErro(resp(404, { error: 'Request failed with status code 404' }))).toBe(MSG_4XX);
  });
  it('cancelado = vazio', () => expect(mensagemErro(new AxiosError('x', 'ERR_CANCELED'))).toBe(''));
  it('Error técnico → fallback; Error legível passa', () => {
    expect(mensagemErro(new Error('Network Error'), 'Falhou.')).toBe('Falhou.');
    expect(mensagemErro(new Error('Arquivo inválido.'))).toBe('Arquivo inválido.');
  });
  it('nenhuma saída crua', () => {
    for (const e of [resp(400, {}), resp(500, {}), resp(403, { error: 'Origem não permitida' }), new AxiosError('Network Error', 'ERR_NETWORK'), new AxiosError('timeout of 30000ms exceeded', 'ECONNABORTED')])
      expect(mensagemErro(e)).not.toMatch(/Network Error|Request failed|timeout of|ao lado/i);
  });
});

describe('mensagemErroAdmin', () => {
  it('503 mantém a explicação do servidor; demais passam pelo tradutor', () => {
    expect(mensagemErroAdmin(resp(503, { error: 'Token admin não configurado.' }), 'x')).toBe('Token admin não configurado.');
    expect(mensagemErroAdmin(new AxiosError('Network Error', 'ERR_NETWORK'), 'x')).toBe(MSG_REDE);
  });
});
