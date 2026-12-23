/**
 * Ponta a ponta sem navegador: corpo montado pelo formulário → validação e motor da API →
 * rótulos da tela → leitura → PDF e Excel. Falha se um campo do resultado ficar sem rótulo.
 */
import { describe, it, expect, vi } from 'vitest';
import * as XLSX from 'xlsx';
import { CATALOGO, TODOS_CALCULOS } from '../src/components/tesouraria/catalogo';
import type { CalcDef } from '../src/components/tesouraria/calcConfig';
import { relatorioDeCalculo } from '../src/lib/relatorio/calculo';
import { gerarExcel } from '../src/lib/relatorio/excel';
import { gerarPDF } from '../src/lib/relatorio/pdf';
import { formatarSaida } from '../src/lib/saidaCalculo';

/** 0,5% em todo mês, no lugar das séries do Banco Central. */
vi.mock('../../api/src/services/BCBService', () => ({
  SERIE_AUXILIAR: { SELIC_MES: 'SELIC_MES', TAXA_LEGAL: 'TAXA_LEGAL', POUPANCA: 'POUPANCA' },
  getIndexDataWithCache: async (serie: string, de: Date, ate: Date) => {
    const data: { date: Date; value: number }[] = [];
    if (serie === 'POUPANCA') for (const d = new Date(de); d <= ate; d.setDate(d.getDate() + 1)) data.push({ date: new Date(d), value: 0.5 });
    else for (const d = new Date(de.getFullYear(), de.getMonth(), 1); d <= ate; d.setMonth(d.getMonth() + 1)) data.push({ date: new Date(d), value: 0.5 });
    return { data, fromCache: true };
  },
}));
const { CALCULOS_CONTABEIS, SCHEMAS_CONTABEIS } = await import('../../api/src/routes/calculosContabeis');

const NOVOS = TODOS_CALCULOS.filter(c => c.saida);
/** O que falta aos valores iniciais para calcular. */
const EXTRAS: Record<string, Record<string, any>> = {
  'titulo-vna': { vna: 4700.123456 },
  'renda-fixa-liquida': { pctIsenta: 92 },
  'debito-judicial': { multa: 10, honorarios: 10 },
  cet: { tarifas: 500, iof: 1200 },
};
const iniciais = (c: CalcDef) => ({ ...Object.fromEntries(c.fields.map(f => [f.key, (typeof f.default === 'function' ? f.default() : f.default) ?? ''])), ...EXTRAS[c.nome] });
const calcular = async (c: CalcDef, extra: Record<string, any> = {}) => {
  const valores: Record<string, any> = { ...iniciais(c), ...extra };
  // JSON ida e volta: o que a tela manda e o que ela recebe.
  const body = JSON.parse(JSON.stringify(c.buildBody(valores)));
  const result = JSON.parse(JSON.stringify(await CALCULOS_CONTABEIS[c.nome](SCHEMAS_CONTABEIS[c.nome].parse(body))));
  return { valores, body, result };
};
const texto = (x: unknown) => JSON.stringify(x);

describe('catálogo', () => {
  it('cada cálculo tem nome único, grupo da sua aba e rota na API', () => {
    const nomes = TODOS_CALCULOS.map(c => c.nome);
    expect(new Set(nomes).size).toBe(nomes.length);
    for (const { grupos, calculos } of Object.values(CATALOGO)) for (const c of calculos) expect(grupos).toContain(c.grupo);
    expect(NOVOS.map(c => c.nome).sort()).toEqual(Object.keys(CALCULOS_CONTABEIS).sort());
  });
});

describe.each(NOVOS.map(c => [c.nome, c] as const))('%s', (_nome, c) => {
  it('calcula com os valores iniciais e todo campo tem rótulo', async () => {
    const { result } = await calcular(c);
    const semRotulo: string[] = [];
    for (const [k, v] of Object.entries(result)) {
      if (v == null) continue;
      if (!c.saida![k]) semRotulo.push(k);
      if (Array.isArray(v) && v.length) for (const col of Object.keys(v[0])) if (!c.saida![`${k}.${col}`]) semRotulo.push(`${k}.${col}`);
    }
    expect(semRotulo).toEqual([]);
    expect(result[c.principal!]).toEqual(expect.any(Number));
    expect(c.formula && c.fonte).toBeTruthy();
  });

  it('a leitura não tem valor vazio nem erro de conta', async () => {
    const { body, result } = await calcular(c);
    expect(texto(c.decidir!(body, result))).not.toMatch(/NaN|undefined|null|Infinity|—/);
    for (const [k, v] of Object.entries(result)) if (typeof v === 'number') expect(formatarSaida(v, c.saida![k][1])).not.toMatch(/NaN|—/);
  });

  it('gera PDF e Excel com resultado, parâmetros, fórmula e fonte', async () => {
    const { valores, body, result } = await calcular(c);
    const rel = relatorioDeCalculo(c, valores, body, result, new Date('2026-12-23T12:00:00Z'));
    expect(rel.parametros.length).toBeGreaterThan(1);
    expect(texto(rel)).not.toMatch(/NaN|undefined/);
    const wb = XLSX.read(await gerarExcel(rel), { type: 'array' });
    const tudo = wb.SheetNames.map(n => XLSX.utils.sheet_to_json<any[]>(wb.Sheets[n], { header: 1 }).flat().join('\n')).join('\n');
    expect(tudo).toContain(c.titulo);
    expect(tudo).toContain(c.fonte!.slice(0, 30));
    expect(tudo).toContain(c.formula!.slice(0, 20));
    expect(wb.SheetNames.length).toBeGreaterThan(rel.tabelas.length);
    expect((await gerarPDF(rel)).output('arraybuffer').byteLength).toBeGreaterThan(3000);
  }, 20_000);
});

describe('variações do formulário', () => {
  const def = (nome: string) => TODOS_CALCULOS.find(c => c.nome === nome)!;

  it('financiamento: ida e volta entre parcela, taxa, prazo e valor', async () => {
    const f = def('financiamento');
    const { result: { parcela } } = await calcular(f, { acharTermo: 'parcela', valor: 50000, taxa: 1.5, prazo: 48 });
    expect((await calcular(f, { acharTermo: 'taxa', valor: 50000, parcela, prazo: 48 })).result.taxaMensal).toBeCloseTo(0.015, 6);
    expect((await calcular(f, { acharTermo: 'valor', parcela, taxa: 1.5, prazo: 48 })).result.valor).toBeCloseTo(50000, 0);
    expect((await calcular(f, { acharTermo: 'prazo', valor: 50000, parcela, taxa: 1.5 })).result.prazo).toBe(48);
  });

  it('projeto: lista de fluxos em pt-BR com negativo', () => {
    expect(def('projeto').buildBody({ ...iniciais(def('projeto')), fluxos: '1.500,50; -200;\n3.000' }).fluxos).toEqual([1500.5, -200, 3000]);
  });

  it('renda fixa: 100% do CDI devolve a taxa do CDI', () => {
    const c = def('renda-fixa-liquida');
    expect(c.buildBody({ ...iniciais(c), pctCdi: 100, cdiAa: 14.4 }).taxaBrutaAa).toBeCloseTo(0.144, 12);
  });
});
