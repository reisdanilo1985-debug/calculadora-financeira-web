/**
 * Rotas dos cálculos contábeis, de débitos, crédito, aplicações e projetos:
 * validação de entrada, busca da série certa no Banco Central e datas civis.
 * Os valores publicados são conferidos no core (referencias-publicadas.test.ts).
 */
import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import { http, HttpResponse } from 'msw';
import { server } from './setup';
import { createApp } from '../src/app';
import { closeDB } from '../src/services/DatabaseService';

const app = createApp();
const calc = (nome: string, body: object) => request(app).post(`/api/tesouraria/calc/${nome}`).send(body);

/** Selic do mês (SGS 4390), taxa legal (29543), IPCA (433) e poupança (195), valores publicados. */
const SERIES: Record<string, [string, string][]> = {
  4390: [['01/01/2026', '1.16'], ['01/02/2026', '1.00'], ['01/03/2026', '1.21'], ['01/04/2026', '1.09']],
  29543: [['01/08/2024', '0.605306'], ['01/09/2024', '0.676227'], ['01/10/2024', '0.706060']],
  433: [['01/08/2024', '-0.02'], ['01/09/2024', '0.44'], ['01/10/2024', '0.56']],
  195: [['01/01/2024', '0.5879'], ['01/02/2024', '0.5079']],
};
let consultadas: string[] = [];

beforeEach(() => {
  process.env.DATABASE_PATH = ':memory:';
  closeDB();
  consultadas = [];
  server.use(http.get(/https:\/\/api\.bcb\.gov\.br\/dados\/serie\/bcdata\.sgs\.(\d+)\/dados/, ({ request: r }) => {
    const serie = new URL(r.url).pathname.match(/sgs\.(\d+)/)![1];
    consultadas.push(serie);
    return HttpResponse.json((SERIES[serie] ?? []).map(([data, valor]) => ({ data, valor })));
  }));
});
afterAll(() => closeDB());

describe('cálculos com série do Banco Central', () => {
  it('tributo em atraso usa a SGS 4390 e soma 1% no mês do pagamento', async () => {
    const res = await calc('tributo-atraso', { valor: 1000, vencimento: '2026-01-20', pagamento: '2026-04-10' });
    expect(res.status).toBe(200);
    expect(consultadas).toContain('4390');
    // Fevereiro (1,00) + março (1,21) + 1% de abril; 80 dias: multa no teto de 20%.
    expect(res.body.jurosPercentual).toBeCloseTo(0.0321, 10);
    expect(res.body).toMatchObject({ juros: 32.1, multa: 200, total: 1232.1 });
  });

  it('taxa legal usa a SGS 29543', async () => {
    const res = await calc('taxa-legal', { valor: 100000, inicio: '2024-09-01', fim: '2024-10-01' });
    expect(res.status).toBe(200);
    expect(consultadas).toContain('29543');
    expect(res.body.juros).toBe(676.23);
  });

  it('débito judicial busca o índice escolhido e só busca a taxa legal quando o regime usa', async () => {
    const corpo = { valor: 1000, dataValor: '2024-09-01', dataFinal: '2024-10-01', indice: 'IPCA' };
    const semJuros = await calc('debito-judicial', { ...corpo, regimeJuros: 'sem-juros' });
    expect(semJuros.status).toBe(200);
    expect(semJuros.body.valorCorrigido).toBe(1004.4);
    expect(consultadas).not.toContain('29543');
    const legal = await calc('debito-judicial', { ...corpo, regimeJuros: 'taxa-legal' });
    expect(legal.status).toBe(200);
    expect(consultadas).toContain('29543');
    expect(legal.body.juros).toBeCloseTo(1004.4 * 0.00676227, 2);
  });

  it('poupança usa a SGS 195, com a data do depósito como início do mês', async () => {
    const res = await calc('poupanca', { valor: 1000, deposito: '2024-01-01', resgate: '2024-03-01' });
    expect(res.status).toBe(200);
    expect(consultadas).toContain('195');
    expect(res.body.mesesCompletos).toBe(2);
    expect(res.body.valorFinal).toBeCloseTo(1000 * 1.005879 * 1.005079, 2);
  });

  it('mês sem dado publicado vira erro claro, nunca conta com zero', async () => {
    const res = await calc('tributo-atraso', { valor: 1000, vencimento: '2026-05-20', pagamento: '2026-08-10' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(res.body.error).toMatch(/Selic/);
  });
});

describe('cálculos sem série', () => {
  it('aceita número em pt-BR e devolve datas como dia civil', async () => {
    const res = await calc('cet', { valor: '100.000,00', dataLiberacao: '2026-01-31', dataPrimeiraParcela: '2026-02-28', prazo: '3', taxa: 0.02 });
    expect(res.status).toBe(200);
    expect(res.body.fluxos[0].data).toBe('2026-01-31');
    expect(res.body.fluxos[1].data).toBe('2026-02-28');
    expect(consultadas).toEqual([]);
  });

  it.each([
    ['financiamento', { acharTermo: 'parcela', valor: 5440, taxa: 0.055, prazo: 6 }, 'parcela', 1088.97],
    ['depositos-regulares', { acharTermo: 'final', deposito: 100, taxa: 0.01, prazo: 1 }, 'valorFinal', 101],
    ['custo-amortizado', { principal: 1000, custosTransacao: 0, taxaContratualAa: 0.1, periodos: 2, porAno: 1, sistema: 'bullet' }, 'taxaEfetivaAnual', 0.1],
    ['arrendamento', { parcela: 110, periodos: 1, porAno: 1, taxaAa: 0.1, pagamento: 'fim' }, 'passivoInicial', 100],
  ])('%s', async (nome, corpo, campo, esperado) => {
    const res = await calc(nome, corpo);
    expect(res.status).toBe(200);
    expect(res.body[campo]).toBeCloseTo(esperado, 6);
  });

  it.each([
    ['financiamento', { acharTermo: 'parcela', valor: -1, taxa: 0.01, prazo: 6 }],
    ['cet', { valor: 1000, dataLiberacao: '2026-13-40', dataPrimeiraParcela: '2026-02-28', prazo: 3, taxa: 0.02 }],
    ['projeto', { investimento: 100, fluxos: [], taxaMinima: 0.1 }],
    ['arrendamento', { parcela: 100, periodos: 99999, porAno: 12, taxaAa: 0.1, pagamento: 'fim' }],
    ['taxa-legal', { valor: 100, inicio: '1900-01-01', fim: '2026-01-01' }],
  ])('%s recusa entrada inválida com 400', async (nome, corpo) => {
    const res = await calc(nome, corpo);
    expect(res.status).toBe(400);
    expect(res.body.error).toBeTruthy();
  });
});
