import { describe, it, expect } from 'vitest';
import { AxiosError } from 'axios';
import { mensagemErro } from '@/lib/erros';

const resp = (status: number, data: unknown) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, { status, data, statusText: '', headers: {}, config: {} as never });

describe('mensagemErro', () => {
  it('sem resposta = sem conexão (nunca "Network Error")', () => {
    const m = mensagemErro(new AxiosError('Network Error', 'ERR_NETWORK'));
    expect(m).toBe('Sem conexão. Este cálculo precisa de internet.');
  });
  it('timeout', () => {
    expect(mensagemErro(new AxiosError('timeout of 30000ms exceeded', 'ECONNABORTED'))).toMatch(/demorou/);
  });
  it('5xx', () => expect(mensagemErro(resp(503, {}))).toBe('O servidor teve um problema. Tente novamente em instantes.'));
  it('4xx com mensagem do servidor', () => expect(mensagemErro(resp(400, { error: 'Taxa inválida.' }))).toBe('Taxa inválida.'));
  it('4xx sem mensagem', () => expect(mensagemErro(resp(400, {}))).toMatch(/Confira os campos/));
  it('429', () => expect(mensagemErro(resp(429, {}))).toMatch(/Muitas tentativas/));
  it('cancelado = vazio', () => expect(mensagemErro(new AxiosError('x', 'ERR_CANCELED'))).toBe(''));
  it('Error genérico técnico → fallback', () => expect(mensagemErro(new Error('Network Error'))).toBe('Não foi possível calcular. Tente novamente.'));
  it('nenhuma saída contém "ao lado"', () => {
    for (const e of [resp(400, {}), resp(500, {}), new AxiosError('Network Error', 'ERR_NETWORK')]) expect(mensagemErro(e)).not.toMatch(/ao lado/);
  });
});
