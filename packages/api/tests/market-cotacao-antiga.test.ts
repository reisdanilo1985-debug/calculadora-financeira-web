import { describe, it, expect } from 'vitest';
import { cotacaoValida } from '../src/services/MarketDashboardService';

const agora = Date.parse('2026-12-22T21:00:00Z');
const q = (regularMarketTime: unknown, regularMarketPrice = 100) => ({ symbol: 'X', regularMarketPrice, regularMarketTime });

describe('faixa de cotações: só o que é recente', () => {
  it('aceita cotação do dia e de antes de um feriado prolongado', () => {
    expect(cotacaoValida(q('2026-12-22T20:59:00Z'), agora)).toBe(true);
    expect(cotacaoValida(q(new Date('2026-12-18T21:00:00Z')), agora)).toBe(true);
  });
  it('recusa contrato sem negócio há semanas e preço zerado', () => {
    expect(cotacaoValida(q('2026-11-30T21:00:00Z'), agora)).toBe(false);
    expect(cotacaoValida(q('2026-12-22T20:59:00Z', 0), agora)).toBe(false);
  });
});
