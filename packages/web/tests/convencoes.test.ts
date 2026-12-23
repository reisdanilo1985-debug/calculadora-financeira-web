import { describe, it, expect } from 'vitest';
import { rfPelaInflacao } from '../src/components/wacc/WaccForm';
import { linhasMemorial } from '../src/lib/memorial';
import { getCalcByNome } from '../src/components/tesouraria/calcConfig';
import { SNAPSHOT_PADRAO } from '../src/lib/snapshot';

describe('WACC: inflação digitada', () => {
  it('com as metas (3% e 2%) devolve a Rf de referência da API: 4,97%', () => expect(rfPelaInflacao(3.95, 3, 2)).toBe(4.97));
  it('cada ponto a mais de inflação sobe a Rf em cerca de 1 ponto', () => expect(rfPelaInflacao(3.95, 4, 2)).toBe(5.99));
});

describe('SOFR: ano da taxa efetiva', () => {
  it('abre em 365 dias e aceita 360', () => {
    const c = getCalcByNome('us-money-market')!;
    expect(c.fields.find(f => f.key === 'anoEfetivo')!.default).toBe('365');
    expect(c.buildBody({ modo: 'sofr', sofrAa: 4.3, spreadAa: 1.5, diasSofr: 90, anoEfetivo: '360' }).anoEfetivo).toBe(360);
  });
});

describe('juros simples: base na memória e no pedido', () => {
  const r = { thesisType: 'CORRECAO_COM_JUROS', indexType: 'IPCA', dayCountBasis: 365, currency: 'BRL', memoryRows: [] } as any;
  const e = { ...SNAPSHOT_PADRAO, interestRate: 6, interestRateMode: 'aa', interestType: 'SIMPLES' } as any;
  it('a fórmula diz sobre qual valor os juros incidem', () => {
    const f = (x: object) => linhasMemorial(r, new Date(), { ...e, ...x })[0].valor;
    expect(f({ simpleInterestBase: 'CORRIGIDO' })).toContain('+ principal corrigido ×');
    expect(f({})).toContain('+ principal ×');
  });
});
