import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { abrirExcel, formulaCelula, letraParaColuna, linhasComoObjetos, valorCelula } from './lerExcel';
import { calcularLocal } from '../src/lib/calculoLocal';
import { linhasMemorial } from '../src/lib/memorial';
import { montarRelatorio, observacaoBR } from '../src/lib/relatorio/modelo';
import { gerarExcel } from '../src/lib/relatorio/excel';
import { gerarPDF, linhasParaPdf, textoPdf, LIMITE_LINHAS_PDF } from '../src/lib/relatorio/pdf';
import { SNAPSHOT_PADRAO, type FormSnapshot } from '../src/lib/snapshot';
import type { CalculationResult } from '../src/lib/api';

const price = (n = 12, principal = 100000): Promise<CalculationResult> => calcularLocal({
  thesisType: 'FLUXO_COMPLETO', indexType: 'CDI', dayCountBasis: 252, currency: 'BRL', initialAmount: principal,
  startDate: '2026-01-15', endDate: '2026-01-15', amortizationSystem: 'PRICE', remunerationRate: 12.682503013196978,
  numberOfPeriods: n, installmentPeriodicity: 'MONTHLY',
} as any);

/** Memória diária fictícia: `n` dias a 0,05% ao dia, com um aporte e uma amortização. */
function correcao(n: number, extra: Partial<CalculationResult> = {}): CalculationResult {
  const memoryRows: any[] = [];
  let saldo = 1000, fator = 1;
  for (let i = 0; i < n; i++) {
    fator *= 1.0005; saldo *= 1.0005;
    const aporte = i === 5 ? 200 : 0, amort = i === 9 ? 100 : 0;
    saldo += aporte - amort;
    memoryRows.push({
      date: new Date(Date.UTC(2020, 0, 2 + i, 12)).toISOString(), indexRate: 13.4, dailyFactor: 1.0005,
      accumulatedFactor: fator, balance: saldo, isProjected: false, ...(aporte && { contributionAmount: aporte }), ...(amort && { amortizationAmount: amort }),
    });
  }
  return {
    thesisType: 'CORRECAO_SIMPLES', indexType: 'CDI', dayCountBasis: 252, currency: 'BRL', initialAmount: 1000,
    finalAmount: saldo, accumulatedFactor: fator, variationPercent: (fator - 1) * 100, totalAmortized: 100, totalContributed: 200,
    startDate: memoryRows[0].date, endDate: memoryRows[n - 1].date, memoryRows, hasProjections: false, ...extra,
  } as unknown as CalculationResult;
}
const ler = async (r: CalculationResult, snapshot?: FormSnapshot) => {
  const pacote = await gerarExcel(montarRelatorio(r, { snapshot }));
  return { pacote, wb: await abrirExcel(pacote) };
};

describe('relatório exportado: conteúdo', () => {
  it('ganho = saldo + amortizado − principal − aportado (a mesma conta da tela)', () => {
    const r = correcao(30);
    const ganho = montarRelatorio(r).kpis.find(k => k.rotulo === 'Ganho bruto')!.valor as number;
    expect(ganho).toBeCloseTo(r.finalAmount + 100 - 1000 - 200, 8);
  });

  it('aporte aparece na memória e no resumo', () => {
    const rel = montarRelatorio(correcao(30));
    expect(rel.tabelas[0].colunas.map(c => c.chave)).toContain('aporte');
    expect(rel.resultados.find(x => x.id === 'aportado')?.valor).toBe(200);
  });

  it('SOFR em dólar: nenhum rótulo em reais', () => {
    const rel = montarRelatorio(correcao(30, { currency: 'USD', indexType: 'SOFR' } as any));
    expect(rel.moeda).toBe('USD');
    expect(rel.tabelas[0].colunas.some(c => c.rotulo.includes('(R$)'))).toBe(false);
    expect(rel.tabelas[0].colunas.some(c => c.rotulo.includes('(US$)'))).toBe(true);
  });

  it('valor presente traz VPL, TIR e fluxos descontados, sem falar de CDI', async () => {
    const r = await calcularLocal({
      thesisType: 'VALOR_PRESENTE', indexType: 'CDI', dayCountBasis: 365, currency: 'BRL', initialAmount: 0, startDate: '2026-01-02', endDate: '2027-01-02',
      discountRate: 10, referenceDate: '2026-01-02', cashFlows: [{ date: '2026-01-02', amount: -1000 }, { date: '2027-01-02', amount: 1200 }],
    } as any);
    const rel = montarRelatorio(r);
    expect(rel.heroi.rotulo).toMatch(/VPL/);
    expect(rel.heroi.valor).toBeCloseTo(1200 / 1.1 - 1000, 2);
    expect(rel.resultados.find(x => x.rotulo === 'TIR (% a.a.)')?.valor).toBeCloseTo(20, 4);
    expect(JSON.stringify(rel)).not.toMatch(/CDI|SGS/);
  });

  it('entradas do cálculo saem em Parâmetros (o relatório pode ser refeito)', () => {
    const snap: FormSnapshot = { ...SNAPSHOT_PADRAO, indexType: 'CDI', amount: 1000, startDate: '2020-01-02', endDate: '2020-01-31', spreadMode: 'percentage', spreadValue: 110 };
    const rel = montarRelatorio(correcao(30), { snapshot: snap });
    expect(rel.parametros.find(p => p.rotulo === 'Spread')?.valor).toMatch(/110/);
    expect(rel.titulo).toContain('110,00% do CDI');
  });

  it('observação do motor sai em pt-BR, sem mexer em datas e percentuais', () => {
    expect(observacaoBR('Inclui juros diferidos: 1235307717.65')).toBe('Inclui juros diferidos: 1.235.307.717,65');
    expect(observacaoBR('Juros compostos: 6% a.a. em 01/02/2024')).toBe('Juros compostos: 6% a.a. em 01/02/2024');
  });
});

describe('memorial', () => {
  it('fluxo completo e valor presente informam taxa digitada, não uma série do BCB que não usaram', async () => {
    expect(linhasMemorial(await price(), new Date()).find(l => l.rotulo === 'fonte')?.valor).toBe('taxa informada pelo usuário');
    expect(linhasMemorial(correcao(5), new Date()).find(l => l.rotulo === 'fonte')?.valor).toBe('BCB SGS 12');
  });
});

describe('PDF', () => {
  it('memória de 1.507 linhas vai inteira (antes era cortada em 500)', () => {
    const { indices, resumida } = linhasParaPdf(montarRelatorio(correcao(1507)).tabelas[0]);
    expect(resumida).toBe(false);
    expect(indices).toHaveLength(1507);
  });

  it('acima do limite: resume por mês, avisa e mantém primeira, última e eventos', () => {
    const t = montarRelatorio(correcao(LIMITE_LINHAS_PDF + 500)).tabelas[0];
    const { indices, resumida } = linhasParaPdf(t);
    expect(resumida).toBe(true);
    expect(indices).toEqual(expect.arrayContaining([0, 5, 9, t.linhas.length - 1]));
    expect(indices.length).toBeLessThan(250);
  });

  it('troca os sinais que a fonte não tem', () => {
    expect(textoPdf('02/01/2025 → 02/01/2026; Π fatores ≥ 1')).toBe('02/01/2025 a 02/01/2026; produto dos fatores >= 1');
  });

  it('gera o arquivo com e sem a fonte do site', async () => {
    const fonte = (n: string) => fs.readFileSync(path.join(__dirname, '../src/assets/fontes', n)).toString('base64');
    const rel = montarRelatorio(await price());
    for (const f of [null, { regular: fonte('IBMPlexMono-Regular.ttf'), semi: fonte('IBMPlexMono-SemiBold.ttf') }]) {
      const doc = await gerarPDF(rel, f);
      expect(Buffer.from(doc.output('arraybuffer')).subarray(0, 5).toString()).toBe('%PDF-');
      expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('Excel', () => {
  it('cronograma: cabeçalho na linha 1, uma linha por parcela, números e datas de verdade', async () => {
    const r = await price();
    const { wb } = await ler(r);
    const linhas = linhasComoObjetos(wb.getWorksheet('Cronograma')!);
    expect(linhas).toHaveLength(12);
    expect(linhas[0].Data).toBeInstanceOf(Date);
    expect(linhas.reduce((s, l) => s + Math.round(Number(l['Amortização (R$)']) * 100), 0)).toBe(100000_00);
    expect(linhas[11]['Saldo final (R$)']).toBe(0);
  });

  it('totais do Resumo são fórmulas que batem com o valor gravado', async () => {
    const { wb } = await ler(await price());
    const resumo = wb.getWorksheet('Resumo')!;
    let linha = 0;
    for (let r = 1; r <= resumo.rowCount; r++) {
      if (valorCelula(resumo.getCell(r, 1).value) === 'Total pago' && formulaCelula(resumo.getCell(r, 2).value)) {
        linha = r;
        break;
      }
    }
    expect(linha).toBeGreaterThan(0);
    const cel = resumo.getCell(linha, 2).value;
    const formula = formulaCelula(cel)!;
    const col = /SUM\('Cronograma'!([A-Z])2:\1(\d+)\)/.exec(formula)!;
    const cronograma = wb.getWorksheet('Cronograma')!;
    const coluna = letraParaColuna(col[1]);
    let soma = 0;
    for (let i = 2; i <= Number(col[2]); i++) soma += Number(valorCelula(cronograma.getCell(i, coluna).value));
    expect(soma).toBeCloseTo(Number(valorCelula(cel)), 2);
  });

  it('leva todas as linhas, a marca e um gráfico nativo ligado aos dados', async () => {
    const { pacote, wb } = await ler(correcao(700));
    expect(linhasComoObjetos(wb.getWorksheet('Memória de Cálculo')!)).toHaveLength(700);
    const zip = await JSZip.loadAsync(pacote);
    expect(Object.keys(zip.files).some(f => /xl\/media\/.+\.png$/.test(f))).toBe(true);
    const grafico = await zip.file('xl/charts/chart1.xml')!.async('string');
    expect(grafico).toMatch(/'Memória de Cálculo'!\$[A-Z]\$2:\$[A-Z]\$701/);
  });
});
