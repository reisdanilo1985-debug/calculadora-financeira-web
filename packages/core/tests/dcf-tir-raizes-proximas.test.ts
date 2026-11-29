/**
 * Auditoria 12C · Estágio 3 (achado do auditor externo na comparação F4b): TIR com duas raízes MUITO próximas.
 * −1.000.000; +2.203.000; −1.213.302 em intervalos de 360 dias (base 360): o VPL em u = 1 + i é proporcional a
 * (u − 1,101)(u − 1,102), isto é, TIR = 10,1% e 10,2% a.a. (raízes distantes 0,1 p.p., menos que o passo da varredura).
 * Conta independente: Π(u − r) = u² − 2,203u + 1,213302 (os coeficientes são os próprios fluxos).
 */
import { describe, it, expect } from 'vitest';
import { calculate, CalculationInput, DayCountBasis, IndexType, ThesisType } from '../src';

const d = (iso: string) => { const [y, m, dd] = iso.split('-').map(Number); return new Date(y, m - 1, dd); };
const entrada = (fluxos: [string, number][], taxa: number): CalculationInput => ({
  initialAmount: 0, startDate: d('2025-01-01'), endDate: d('2025-01-01'), indexType: IndexType.PREFIXADA,
  dayCountBasis: DayCountBasis.DC360, thesisType: ThesisType.VALOR_PRESENTE,
  cashFlows: fluxos.map(([data, valor]) => ({ date: d(data), amount: valor })),
  discountRate: taxa, referenceDate: d('2025-01-01'),
});

describe('DCF · TIR com raízes próximas (menos que o passo da varredura)', () => {
  const fluxos: [string, number][] = [['2025-01-01', -1000000], ['2025-12-27', 2203000], ['2026-12-22', -1213302]];
  it('acha as duas TIRs 10,1% e 10,2% a.a. (antes: "Não há TIR")', () => {
    const r = calculate(entrada(fluxos, 10));
    expect(r.dcfResult?.irrWarning ?? '').not.toMatch(/Não há TIR/);
    const irrs = (r.dcfResult?.irrs ?? []).slice().sort((a, b) => a - b);
    expect(irrs).toHaveLength(2);
    expect(irrs[0]).toBeCloseTo(10.1, 6);
    expect(irrs[1]).toBeCloseTo(10.2, 6);
  });
  it('fluxo comum (uma raiz) segue igual: −1000, 1100 em 360 dias → 10%', () => {
    const r = calculate(entrada([['2025-01-01', -1000], ['2025-12-27', 1100]], 5));
    expect(r.dcfResult?.irrs).toHaveLength(1);
    expect(r.dcfResult!.irrs![0]).toBeCloseTo(10, 8);
  });
});
