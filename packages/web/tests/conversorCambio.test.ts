import { describe, it, expect } from 'vitest';
import { converter, fmtMoeda, moedasSemDados } from '../src/lib/conversorCambio';

const c = (currency: string, rate: number) => ({ currency, rate, date: '2026-12-22', fonte: 'BCB' });
const cotacoes = [c('USD', 5.94), c('CNY', 0.8445)];

describe('conversor instantâneo', () => {
  it('real para yuan e yuan para dólar pela venda', () => {
    const r = converter(1000, 'BRL', 'CNY', cotacoes);
    expect(r.estado === 'ok' && r.valor).toBeCloseTo(1000 / 0.8445, 8);
    const u = converter(1000, 'CNY', 'USD', cotacoes);
    expect(u.estado === 'ok' && u.valor).toBeCloseTo((1000 * 0.8445) / 5.94, 8);
    expect(u.estado === 'ok' && u.cotacoes.map(x => x.currency)).toEqual(['CNY', 'USD']);
  });
  it('moeda sem cotação é dita pelo nome, mesmo com valor informado', () => {
    expect(converter(1000, 'BRL', 'CNY', [c('USD', 5.94)])).toEqual({ estado: 'sem-cotacao', moedas: ['CNY'] });
  });
  it('sem valor é outra coisa', () => {
    expect(converter(0, 'BRL', 'USD', cotacoes)).toEqual({ estado: 'sem-valor' });
  });
  it('mesma moeda converte 1 para 1, sem repetir a cotação', () => {
    const r = converter(10, 'USD', 'USD', cotacoes);
    expect(r).toMatchObject({ estado: 'ok', valor: 10, taxa: 1 });
    expect(r.estado === 'ok' && r.cotacoes).toHaveLength(1);
  });
  it('iene sai em pt-BR (milhar com ponto)', () => {
    expect(fmtMoeda(28900.4, 'JPY')).toBe('28.900');
  });
  it('consulta do período nomeia a moeda que faltou', () => {
    expect(moedasSemDados([
      { currency: 'USD', count: 1, data: [{ date: '2026-12-22', sellValue: 5.94 }] },
      { currency: 'CNY', count: 0, data: [], erro: 'A fonte de CNY não respondeu.' },
      { currency: 'EUR', count: 0, data: [] },
    ])).toEqual(['A fonte de CNY não respondeu.', 'EUR: nenhuma cotação publicada no período.']);
  });
});
