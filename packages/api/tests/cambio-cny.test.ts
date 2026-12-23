import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { http, HttpResponse } from 'msw';
import { createApp } from '../src/app';
import { idsDoFormulario, lerCsvFechamento, limparCacheFechamento } from '../src/services/FechamentoBcbService';
import { server } from './setup';

// Formato do CSV de fechamento do BCB: data;código;tipo;símbolo;compra;venda;paridade compra;paridade venda
const LINHAS = [
  '18122026;795;A;CNY;0,8401;0,8404;7,0402;7,0410',
  '21122026;795;A;CNY;0,8420;0,8423;7,0395;7,0405',
  '22122026;795;A;CNY;0,8442;0,8445;7,0380;7,0390',
].join('\n');
const FORMULARIO = `<form><select name="ChkMoeda"><option value="61">DOLAR DOS EUA</option>
  <option value="900">RENMIMBI HONG KONG</option><option value="178">RENMIMBI IUAN</option></select></form>`;
const PERIODO = /https:\/\/ptax\.bcb\.gov\.br\/ptax_internet\/consultaBoletim\.do.*/;
const DIARIO = 'https://www4.bcb.gov.br/Download/fechamento/:arquivo';

const boletim = (csv: string) =>
  http.get(PERIODO, ({ request: r }) => {
    const q = new URL(r.url).searchParams;
    if (q.get('method') === 'exibeFormularioConsultaBoletim') return HttpResponse.text(FORMULARIO);
    return q.get('ChkMoeda') === '178' ? HttpResponse.text(csv) : HttpResponse.text('<div class="msgErro">erro</div>');
  });
const foraDoAr = [http.get(PERIODO, () => HttpResponse.error()), http.get(DIARIO, () => new HttpResponse(null, { status: 503 }))];
const taxas = (q: object) => request(createApp()).get('/api/exchange/rates').query({ currencies: 'CNY', startDate: '2026-12-18', endDate: '2026-12-22', ...q });

beforeEach(limparCacheFechamento);

describe('yuan (CNY) pela cotação de fechamento do BCB', () => {
  it('devolve a venda oficial de cada dia útil do período', async () => {
    server.use(boletim(LINHAS));
    const res = await taxas({});
    expect(res.body[0]).toMatchObject({
      currency: 'CNY', count: 3, fonte: 'BCB, boletim de fechamento',
      data: [{ date: '2026-12-18', sellValue: 0.8404 }, { date: '2026-12-21', sellValue: 0.8423 }, { date: '2026-12-22', sellValue: 0.8445 }],
    });
    expect(res.body[0].erro).toBeUndefined();
  });

  it('boletim por período fora do ar: usa os arquivos diários; 404 é dia sem boletim', async () => {
    const pedidos: string[] = [];
    server.use(http.get(PERIODO, () => HttpResponse.error()), http.get(DIARIO, ({ params }) => {
      pedidos.push(String(params.arquivo));
      const data = { '20261218.csv': '18/12/2026', '20261222.csv': '22/12/2026' }[String(params.arquivo)];
      return data ? HttpResponse.text(`${data};220;A;USD;5,9400;5,9406;1,0;1,0\n${data};796;A;CNH;0,9999;0,9999;7,0;7,0\n${data};795;A;CNY;0,8442;0,8445;7,0;7,0`) : new HttpResponse(null, { status: 404 });
    }));
    const res = await taxas({});
    expect(pedidos.sort()).toEqual(['20261218.csv', '20261221.csv', '20261222.csv']); // sem sábado e domingo
    expect(res.body[0].data).toEqual([{ date: '2026-12-18', sellValue: 0.8445 }, { date: '2026-12-22', sellValue: 0.8445 }]);
  });

  it('fonte fora do ar: a resposta diz isso, em vez de parecer "sem cotação"', async () => {
    server.use(...foraDoAr);
    const res = await taxas({});
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ currency: 'CNY', count: 0, data: [] });
    expect(res.body[0].erro).toMatch(/CNY.*não respondeu/);
  });

  it('/latest inclui o yuan e a fonte; se ele falhar, as outras moedas continuam', async () => {
    const sgs = http.get(/https:\/\/api\.bcb\.gov\.br.*/, () => HttpResponse.json([{ data: '22/12/2026', valor: '5.9406' }]));
    const ontem = new Date(Date.now() - 864e5);
    const dia = [ontem.getDate(), ontem.getMonth() + 1].map(n => String(n).padStart(2, '0')).join('') + ontem.getFullYear();
    server.use(sgs, boletim(`${dia};795;A;CNY;0,8442;0,8445;7,0;7,0`));
    const ok = await request(createApp()).get('/api/exchange/latest');
    expect(ok.body.find((r: any) => r.currency === 'CNY')).toMatchObject({ rate: 0.8445, fonte: 'BCB, boletim de fechamento' });
    limparCacheFechamento();
    server.use(sgs, ...foraDoAr);
    const semCny = await request(createApp()).get('/api/exchange/latest');
    expect(semCny.body.map((r: any) => r.currency)).toEqual(['USD', 'EUR', 'GBP', 'JPY', 'CHF']);
  });
});

describe('dólar: falha da fonte também aparece', () => {
  it('SGS fora do ar → erro; SGS 404 (sem valor no período) → vazio sem erro', async () => {
    server.use(http.get(/https:\/\/api\.bcb\.gov\.br.*/, () => HttpResponse.error()));
    expect((await taxas({ currencies: 'USD' })).body[0].erro).toMatch(/USD.*não respondeu/);
    server.use(http.get(/https:\/\/api\.bcb\.gov\.br.*/, () => HttpResponse.json({ erro: { detail: 'Value(s) not found' } }, { status: 404 })));
    const vazio = (await taxas({ currencies: 'USD', startDate: '2026-12-19', endDate: '2026-12-20' })).body[0];
    expect(vazio.count).toBe(0);
    expect(vazio.erro).toBeUndefined();
  });
});

describe('leitura do CSV', () => {
  it('ignora CNH, linhas de erro e lixo; aceita os dois formatos de data', () => {
    expect(lerCsvFechamento('22/12/2026;795;A;CNY;0,8442;0,8445;7;7\n22122026;796;A;CNH;0,8443;0,8446;7;7\n<html>;\n;;;;;;;', 'CNY'))
      .toEqual([{ dia: '2026-12-22', compra: 0.8442, venda: 0.8445 }]);
  });
  it('escolhe o yuan do continente no formulário, não o de Hong Kong', () => {
    expect(idsDoFormulario(FORMULARIO, 'CNY')).toEqual(['178']);
  });
});
