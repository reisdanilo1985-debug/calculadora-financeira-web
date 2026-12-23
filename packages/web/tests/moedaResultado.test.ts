/** Resultado em SOFR é em dólar: a tela não pode rotular ganho e memória em reais. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { MemoryTable } from '../src/components/results/MemoryTable';
import { ResultsSummary } from '../src/components/results/ResultsSummary';

const linha = { date: '2025-01-02', indexRate: 4.3, dailyFactor: 1.0001, accumulatedFactor: 1.0001, balance: 100010, amortizationAmount: 500, isProjected: false };
const resultado: any = {
  initialAmount: 100000, finalAmount: 100010, accumulatedFactor: 1.0001, variationPercent: 0.01, startDate: '2025-01-02', endDate: '2025-01-03',
  indexType: 'SOFR', dayCountBasis: 360, totalAmortized: 500, totalContributed: 0, memoryRows: [linha], hasProjections: false,
  thesisType: 'CORRECAO_SIMPLES', currency: 'USD',
};

describe('moeda do resultado', () => {
  it('SOFR: resumo e memória em US$', () => {
    const memoria = renderToStaticMarkup(createElement(MemoryTable, { rows: [linha] as any, indexType: 'SOFR', currency: 'USD' }));
    const resumo = renderToStaticMarkup(createElement(ResultsSummary, { result: resultado }));
    for (const html of [memoria, resumo]) {
      expect(html).toContain('US$');
      expect(html).not.toContain('R$');
    }
  });
  it('demais índices seguem em R$', () => {
    const html = renderToStaticMarkup(createElement(MemoryTable, { rows: [linha] as any, indexType: 'CDI' }));
    expect(html).toContain('R$');
    expect(html).not.toContain('US$');
  });
});
