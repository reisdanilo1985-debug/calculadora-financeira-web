import { describe, it, expect } from 'vitest';
import { formatValue } from '../src/components/dashboard/LiveTickerBar';

const a = (price: number, type: 'price' | 'yield' | 'index', currency = 'USD') =>
  formatValue({ symbol: 'X', name: 'X', price, change: 0, changePercent: 0, currency, type }).replace(/\u00a0/g, ' ');

describe('faixa de cotações em pt-BR', () => {
  it('índices, dólares e reais com vírgula decimal e ponto de milhar', () => {
    expect(a(165944.88, 'index', 'BRL')).toBe('165.944,88');
    expect(a(84.04, 'price')).toBe('US$ 84,04');
    expect(a(3625, 'price')).toBe('US$ 3.625');
    expect(a(5.6635, 'price', 'BRL')).toBe('R$ 5,66');
    expect(a(5.01, 'yield')).toBe('5,01%');
  });
});
