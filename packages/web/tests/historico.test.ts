import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  LIMITE_HISTORICO, apagarDoHistorico, armazemIndexedDB, armazemMemoria, definirArmazem, entradaValida,
  inserirNoHistorico, limparHistorico, listarHistorico, salvarNoHistorico, type EntradaHistorico,
} from '../src/lib/historico';
import { SNAPSHOT_PADRAO, type FormSnapshot } from '../src/lib/snapshot';

const snap = (amount: number, extra: Partial<FormSnapshot> = {}): FormSnapshot => ({
  ...SNAPSHOT_PADRAO, amount, startDate: '2025-01-01', endDate: '2025-12-31', ...extra,
});
const entrada = (amount: number, t = amount): EntradaHistorico => ({
  id: `id${amount}`, criadoEm: t, tese: 'CORRECAO_SIMPLES', titulo: 'x', resumo: 'r', snapshot: snap(amount), appVersion: '1',
});
const novo = (amount: number) => ({ tese: 'CORRECAO_SIMPLES', titulo: 'Correção simples · CDI', resumo: `R$ ${amount}`, snapshot: snap(amount) });

describe('lógica pura do histórico', () => {
  it('insere no topo e ordena do mais novo ao mais antigo', () => {
    const l = inserirNoHistorico([entrada(1, 10), entrada(2, 20)], entrada(3, 30));
    expect(l.map(e => e.snapshot.amount)).toEqual([3, 2, 1]);
  });
  it('mesmas entradas não duplicam: a nova substitui a antiga', () => {
    const antiga = entrada(5, 10);
    const nova = { ...entrada(5, 99), id: 'outro' };
    const l = inserirNoHistorico([antiga, entrada(6, 20)], nova);
    expect(l.filter(e => e.snapshot.amount === 5)).toHaveLength(1);
    expect(l[0].id).toBe('outro');
  });
  it('respeita o limite: as mais antigas saem', () => {
    let l: EntradaHistorico[] = [];
    for (let i = 1; i <= LIMITE_HISTORICO + 5; i++) l = inserirNoHistorico(l, entrada(i, i));
    expect(l).toHaveLength(LIMITE_HISTORICO);
    expect(l[0].snapshot.amount).toBe(LIMITE_HISTORICO + 5);
    expect(l.at(-1)!.snapshot.amount).toBe(6);
  });
  it('propriedade: nunca passa do limite, sem entradas repetidas e em ordem decrescente', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 80 }), { maxLength: 200 }), valores => {
      let l: EntradaHistorico[] = [];
      valores.forEach((v, i) => { l = inserirNoHistorico(l, { ...entrada(v, i + 1), id: `n${i}` }); });
      expect(l.length).toBeLessThanOrEqual(LIMITE_HISTORICO);
      expect(new Set(l.map(e => e.snapshot.amount)).size).toBe(l.length);
      for (let i = 1; i < l.length; i++) expect(l[i - 1].criadoEm).toBeGreaterThanOrEqual(l[i].criadoEm);
    }));
  });
  it('descarta entradas corrompidas ou de formato antigo', () => {
    expect(entradaValida(null)).toBeNull();
    expect(entradaValida({ id: 'a', criadoEm: 1, snapshot: { thesis: 'X' } })).toBeNull();
    expect(entradaValida(entrada(1))).not.toBeNull();
  });
});

describe.each([
  ['memória', () => armazemMemoria()],
  ['IndexedDB', () => armazemIndexedDB()],
])('API do histórico (%s)', (_nome, criar) => {
  beforeEach(async () => { definirArmazem(criar()); await limparHistorico(); });

  it('salva, lista, apaga um e limpa tudo', async () => {
    const a = await salvarNoHistorico({ ...novo(1), criadoEm: 1 });
    await salvarNoHistorico({ ...novo(2), criadoEm: 2 });
    expect((await listarHistorico()).map(e => e.snapshot.amount)).toEqual([2, 1]);
    await apagarDoHistorico(a!.id);
    expect((await listarHistorico()).map(e => e.snapshot.amount)).toEqual([2]);
    await limparHistorico();
    expect(await listarHistorico()).toEqual([]);
  });
  it('ida e volta preserva o retrato inteiro (inclui fluxos)', async () => {
    const s = snap(1234.56, { thesis: 'VALOR_PRESENTE', dcfRows: [{ date: '2026-01-01', amount: '-1.000,50' }, { date: '2027-01-01', amount: 2000 }], discountRate: 12.5 });
    const e = await salvarNoHistorico({ tese: s.thesis, titulo: 't', resumo: 'r', snapshot: s });
    const [lida] = await listarHistorico();
    expect(lida.snapshot).toEqual(s);
    expect(lida.id).toBe(e!.id);
  });
  it('gravações simultâneas não se perdem', async () => {
    await Promise.all([1, 2, 3, 4, 5].map(n => salvarNoHistorico({ ...novo(n), criadoEm: n })));
    expect((await listarHistorico()).map(e => e.snapshot.amount)).toEqual([5, 4, 3, 2, 1]);
  });
  it('salvar o mesmo cálculo duas vezes mantém uma entrada', async () => {
    await salvarNoHistorico({ ...novo(7), criadoEm: 1 });
    await salvarNoHistorico({ ...novo(7), criadoEm: 2 });
    expect(await listarHistorico()).toHaveLength(1);
  });
});

describe('falha de armazenamento', () => {
  it('salvar devolve null e listar devolve [] sem lançar erro', async () => {
    definirArmazem({ todos: async () => { throw new Error('negado'); }, gravar: async () => { throw new Error('cota'); } });
    expect(await salvarNoHistorico(novo(1))).toBeNull();
    expect(await listarHistorico()).toEqual([]);
    definirArmazem(null);
  });
});
