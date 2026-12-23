/**
 * Cálculos novos contra valores publicados por fonte externa. A fonte está em
 * cada caso; nenhum esperado foi tirado do próprio motor.
 */
import { describe, expect, it } from 'vitest';
import {
  TaxaMensal, aliquotaIof, aliquotaIrRendaFixa, arrendamento, cet, custoAmortizado, debitoJudicial,
  depositosRegulares, financiamento, jurosTaxaLegal, poupanca, projeto, rendaFixaLiquida, tabelaCustoAmortizado,
  taxaLegalDoMes, taxaPeriodica, tirModificada, tituloVna, tributoEmAtraso,
} from '../../src';

const serie = (xs: number[][]): TaxaMensal[] => xs.map(([ano, mes, taxa]) => ({ ano, mes, taxa }));
const d = (iso: string) => { const [a, m, dia] = iso.split('-').map(Number); return new Date(a, m - 1, dia); };

/** Selic acumulada no mês, % (SGS 4390). */
const SELIC = serie([
  [2024, 1, 0.97], [2024, 2, 0.8], [2024, 3, 0.83], [2024, 4, 0.89], [2024, 5, 0.83], [2024, 6, 0.79], [2024, 7, 0.91], [2024, 8, 0.87],
  [2024, 9, 0.84], [2024, 10, 0.93], [2024, 11, 0.79], [2024, 12, 0.93], [2025, 1, 1.01], [2025, 2, 0.99], [2025, 3, 0.96], [2025, 4, 1.06],
  [2025, 5, 1.14], [2025, 6, 1.1], [2025, 7, 1.28], [2025, 8, 1.16], [2025, 9, 1.22], [2025, 10, 1.28], [2025, 11, 1.05], [2025, 12, 1.22],
  [2026, 1, 1.16], [2026, 2, 1.0], [2026, 3, 1.21], [2026, 4, 1.09], [2026, 5, 1.07], [2026, 6, 1.12], [2026, 7, 1.22], [2026, 8, 1.09], [2026, 9, 1.08],
]);

/** Taxa legal, % ao mês (SGS 29543). */
const TAXA_LEGAL = serie([
  [2024, 8, 0.605306], [2024, 9, 0.676227], [2024, 10, 0.704241], [2024, 11, 0.385874], [2024, 12, 0.171924], [2025, 1, 0.589427],
  [2025, 2, 0.902209], [2025, 3, 0], [2025, 4, 0.321969], [2025, 5, 0.6232], [2025, 6, 0.775982], [2025, 7, 0.83488], [2025, 8, 0.942622],
  [2025, 9, 1.305984], [2025, 10, 0.736394], [2025, 11, 1.093764], [2025, 12, 0.851001], [2026, 1, 0.96751], [2026, 2, 0.962232],
  [2026, 3, 0.155714], [2026, 4, 0.768672], [2026, 5, 0.198293], [2026, 6, 0.450641], [2026, 7, 0.706607], [2026, 8, 1.154527], [2026, 9, 1.499119],
]);

describe('Tributos federais em atraso', () => {
  // Receita Federal, "Tabelas para cálculo de acréscimos legais", vigência outubro/2026.
  it.each([
    ['2024-01-31', 33.92], ['2024-06-28', 29.78], ['2024-12-20', 24.51], ['2025-01-31', 23.5], ['2025-07-31', 16.97],
    ['2025-12-19', 11.04], ['2026-01-30', 9.88], ['2026-05-29', 5.51], ['2026-08-31', 2.08], ['2026-09-30', 1.0], ['2026-10-09', 0],
  ])('vencido em %s e pago em outubro/2026: juros de %s%%', (vencimento, juros) => {
    const r = tributoEmAtraso({ valor: 100000, vencimento: d(vencimento), pagamento: d('2026-10-15'), selicMensal: SELIC });
    expect(r.jurosPercentual * 100).toBeCloseTo(juros, 8);
    expect(r.juros).toBeCloseTo(juros * 1000, 2);
  });

  // Mesma tabela: 0,33% por dia, limitada a 20%; o teto chega no 61º dia.
  it.each([[1, 0.33], [30, 9.9], [60, 19.8], [61, 20], [400, 20]])('%i dias de atraso: multa de %s%%', (dias, multa) => {
    const venc = d('2025-01-31');
    const pag = new Date(2025, 0, 31 + dias);
    const r = tributoEmAtraso({ valor: 1000, vencimento: venc, pagamento: pag, selicMensal: SELIC });
    expect(r.multaPercentual * 100).toBeCloseTo(multa, 10);
    expect(r.total).toBeCloseTo(r.principal + r.multa + r.juros, 10);
  });

  it('mês sem Selic publicada é erro, não 0%', () => {
    expect(() => tributoEmAtraso({ valor: 1, vencimento: d('2026-08-31'), pagamento: d('2027-01-10'), selicMensal: SELIC })).toThrow(/Selic mensal/);
  });
});

describe('Taxa legal (Lei 14.905/2024)', () => {
  it('reproduz a taxa de setembro/2024 publicada pelo Banco Central', () => {
    // Agosto/2024: Selic de 10,40% a.a. em 22 dias úteis; IPCA-15 de 0,19% (IBGE). SGS 29543: 0,676227%.
    const fatorDiario = Number(Math.pow(1.104, 1 / 252).toFixed(8));
    expect(taxaLegalDoMes(Math.pow(fatorDiario, 22), 0.19)).toBeCloseTo(0.676227, 5);
  });

  it('nunca é negativa: março/2025 saiu 0%', () => {
    expect(taxaLegalDoMes(1.0099, 1.23)).toBe(0); // Selic 0,99% e IPCA-15 1,23% em fevereiro/2025
  });

  it('soma simples dos meses: 17,78% de setembro/2024 a setembro/2026', () => {
    // law.goothy.com.br, "Taxa legal: como calcular os juros do art. 406 mês a mês".
    const r = jurosTaxaLegal({ valor: 1000, inicio: d('2024-09-01'), fim: d('2026-10-01'), taxaLegalMensal: TAXA_LEGAL });
    expect(r.jurosPercentual * 100).toBeCloseTo(17.78, 2);
    expect(r.composicao).toHaveLength(25);
  });

  it('mês quebrado entra por dias corridos (Resolução CMN 5.171, art. 6º)', () => {
    const r = jurosTaxaLegal({ valor: 100000, inicio: d('2024-09-16'), fim: d('2024-10-01'), taxaLegalMensal: TAXA_LEGAL });
    expect(r.juros).toBe(338.11); // 100.000 × 0,676227% × 15/30
  });

  it('não vale antes de 30/08/2024', () => {
    expect(() => jurosTaxaLegal({ valor: 1, inicio: d('2024-08-29'), fim: d('2024-12-01'), taxaLegalMensal: TAXA_LEGAL })).toThrow(/30\/08\/2024/);
  });
});

describe('Débito judicial', () => {
  it('art. 523 do CPC: exemplo publicado de R$ 10.000', () => {
    // calculos.adv.br, "Calculadora de cumprimento de sentença": fator 1,136206, 33 meses a 1%, multa e honorários de 10%.
    const r = debitoJudicial({
      valor: 10000, dataValor: d('2021-01-10'), dataFinal: d('2023-10-10'), indiceMensal: [
        { ano: 2021, mes: 1, taxa: 13.6206 },
        ...Array.from({ length: 32 }, (_, k) => ({ ano: 2021 + Math.floor((k + 1) / 12), mes: ((k + 1) % 12) + 1, taxa: 0 })),
      ],
      regimeJuros: 'um-por-cento', multa: 0.1, honorarios: 0.1,
    });
    expect(r).toMatchObject({ valorCorrigido: 11362.06, juros: 3749.48, subtotal: 15111.54, multa: 1511.15, honorarios: 1511.15, total: 18133.84 });
  });

  it('regime misto: 1% ao mês até 29/08/2024 e taxa legal depois', () => {
    const r = debitoJudicial({ valor: 100000, dataValor: d('2024-02-29'), dataFinal: d('2024-10-01'), regimeJuros: 'misto', taxaLegalMensal: TAXA_LEGAL });
    // 6 meses (29/02 a 29/08) + 1 dia (até 30/08) a 1%; 2 dias de agosto e setembro inteiro pela taxa legal.
    expect(r.jurosUmPorCento * 100).toBeCloseTo(6 + 1 / 30, 8);
    expect(r.jurosTaxaLegal * 100).toBeCloseTo((0.605306 * 2) / 31 + 0.676227, 8);
    expect(r.total).toBeCloseTo(100000 * (1 + r.jurosUmPorCento + r.jurosTaxaLegal), 1);
  });
});

describe('Financiamento com prestações fixas', () => {
  it('parcela: R$ 5.440 em 6 vezes a 5,5% = R$ 1.088,97', () => {
    // UFV/CEAD, TAD011 Matemática Financeira, p. 35.
    expect(financiamento({ acharTermo: 'parcela', valor: 5440, taxa: 0.055, prazo: 6 }).parcela).toBe(1088.97);
  });
  it('taxa: 48 parcelas de 200 para 8.000 = 9,24% ao ano nominal', () => {
    // Microsoft, função TAXA: TAXA(4*12; -200; 8000)*12.
    expect(financiamento({ acharTermo: 'taxa', valor: 8000, parcela: 200, prazo: 48 }).taxaMensal * 12).toBeCloseTo(0.0924, 4);
  });
  it('os quatro termos fecham entre si', () => {
    const p = financiamento({ acharTermo: 'parcela', valor: 5440, taxa: 0.055, prazo: 6 });
    expect(financiamento({ acharTermo: 'valor', parcela: p.parcela, taxa: 0.055, prazo: 6 }).valor).toBeCloseTo(5440, 1);
    expect(financiamento({ acharTermo: 'taxa', valor: 5440, parcela: p.parcela, prazo: 6 }).taxaMensal).toBeCloseTo(0.055, 5);
    expect(financiamento({ acharTermo: 'prazo', valor: 5440, parcela: 1088.98, taxa: 0.055 }).prazo).toBe(6);
  });
  it('taxa zero e dívida que nunca termina', () => {
    expect(financiamento({ acharTermo: 'parcela', valor: 1200, taxa: 0, prazo: 12 }).parcela).toBe(100);
    expect(() => financiamento({ acharTermo: 'prazo', valor: 1000, parcela: 10, taxa: 0.01 })).toThrow(/nunca termina/);
    expect(() => financiamento({ acharTermo: 'taxa', valor: 1000, parcela: 50, prazo: 12 })).toThrow(/negativa/);
  });
});

describe('Depósitos regulares', () => {
  // Banco Central, Calculadora do Cidadão, ajuda de "Aplicação com depósitos regulares": os enunciados
  // só fecham com depósito no INÍCIO do mês (no fim do mês dariam 360,68 e 936,85).
  it('R$ 50 por mês a 1%: 7 meses para juntar R$ 364,50', () => {
    const r = depositosRegulares({ acharTermo: 'prazo', deposito: 50, taxa: 0.01, valorFinal: 364.5 });
    expect(Math.round(r.prazoExato!)).toBe(7);
    expect(depositosRegulares({ acharTermo: 'final', deposito: 50, taxa: 0.01, prazo: 7 }).valorFinal).toBeCloseTo(364.28, 2);
  });
  it('9 depósitos de R$ 100 que viram R$ 946,30: 1% ao mês', () => {
    expect(depositosRegulares({ acharTermo: 'taxa', deposito: 100, prazo: 9, valorFinal: 946.3 }).taxaMensal).toBeCloseTo(0.01, 4);
  });
  it('acha o depósito para R$ 8.500 em 6 meses a 0,85%', () => {
    const { deposito } = depositosRegulares({ acharTermo: 'deposito', prazo: 6, taxa: 0.0085, valorFinal: 8500 });
    let saldo = 0;
    for (let k = 0; k < 6; k++) saldo = (saldo + deposito) * 1.0085;
    expect(saldo).toBeCloseTo(8500, 1);
  });
});

describe('Custo Efetivo Total', () => {
  it('R$ 1.000 em 5 parcelas de R$ 205,73, com R$ 60 de custos: 43,93% ao ano', () => {
    // Ministério da Justiça, Boletim Consumo e Finanças nº 8 (CET), exemplo do Banco Central: 3,08% ao mês.
    const r = cet({ valor: 1000, tarifas: 50, iof: 10, parcela: 205.73, prazo: 5, dataLiberacao: d('2026-01-15'), dataPrimeiraParcela: d('2026-02-15') });
    expect(r.valorLiberado).toBe(940);
    // O exemplo conta meses iguais; a norma manda contar dias corridos (150 dias de 15/02 a 15/06 dão 44,5%).
    const mensal = taxaPeriodica([940, ...Array(5).fill(-205.73)]).toNumber();
    expect(mensal).toBeCloseTo(0.0308, 4);
    expect(Math.pow(1 + mensal, 12) - 1).toBeCloseTo(0.4393, 3);
    expect(Math.abs(r.cetAnual - 0.4393)).toBeLessThan(0.01);
    expect(r.taxaContratoMensal).toBeCloseTo(0.0095, 4);
  });
});

describe('Custo Efetivo Total: outra referência publicada', () => {
  it('R$ 9.500 líquidos em 24 parcelas de R$ 590: cerca de 50,66% ao ano', () => {
    // valorfinal.com.br, guia "O que é CET": 3,47% ao mês e 50,66% ao ano, em meses iguais. Por dias
    // corridos (Resolução CMN 4.881) o prazo é quase o mesmo: 24 meses são 730 dias.
    const r = cet({ valor: 10000, tarifas: 500, parcela: 590, prazo: 24, dataLiberacao: d('2025-01-15'), dataPrimeiraParcela: d('2025-02-15') });
    expect(r.valorLiberado).toBe(9500);
    expect(Math.abs(r.cetAnual - 0.5066)).toBeLessThan(0.003);
    expect(r.cetMensal).toBeCloseTo(0.0347, 3);
  });
});

describe('Custo amortizado (CPC 48)', () => {
  it('IFRS 9, guia de implementação B.26: 1.000 por 1.250 em 5 anos, com 59 por ano', () => {
    const { taxa, linhas } = tabelaCustoAmortizado(1000, [59, 59, 59, 59, 1309]);
    expect(taxa.toNumber()).toBeCloseTo(0.1, 3);
    expect(linhas.map(l => Math.round(l.saldoFinal.toNumber()))).toEqual([1041, 1086, 1136, 1190, 0]);
    expect(linhas.map(l => Math.round(l.despesa.toNumber()))).toEqual([100, 104, 109, 114, 119]); // a norma mostra 113 no 4º ano, por arredondar o saldo
  });
  it.each(['bullet', 'price', 'sac'] as const)('%s: custos apropriados somam os custos pagos', sistema => {
    const r = custoAmortizado({ principal: 1_000_000, custosTransacao: 25_000, taxaContratualAa: 0.14, periodos: 24, porAno: 12, sistema });
    expect(r.taxaEfetivaAnual).toBeGreaterThan(0.14);
    expect(r.totalDespesa - r.totalJurosContratuais).toBeCloseTo(25_000, 1);
    expect(r.tabela.at(-1)!.saldoFinal).toBe(0);
  });
  it('sem custos, a taxa efetiva é a contratual', () => {
    expect(custoAmortizado({ principal: 1000, custosTransacao: 0, taxaContratualAa: 0.1, periodos: 12, porAno: 12, sistema: 'price' }).taxaEfetivaAnual).toBeCloseTo(0.1, 10);
  });
});

describe('Arrendamento (CPC 06)', () => {
  it('IFRS 16, exemplo ilustrativo 13: 10 pagamentos antecipados de 50.000 a 5%', () => {
    const r = arrendamento({ parcela: 50000, periodos: 10, porAno: 1, taxaAa: 0.05, pagamento: 'inicio', custosDiretos: 20000, incentivos: 5000 });
    expect(Math.round(r.passivoInicial)).toBe(355391);
    expect(Math.round(r.direitoDeUso)).toBe(420391);
    // A norma arredonda os saldos em unidades a cada ano: a tabela dela pode diferir em 1.
    const norma = {
      juros: [17770, 16158, 14466, 12689, 10823, 8865],
      passivoFinal: [373161, 339319, 303785, 266474, 227297, 186162],
      direitoDeUsoFinal: [378352, 336313, 294274, 252235, 210196, 168157],
    };
    for (const [coluna, valores] of Object.entries(norma)) {
      valores.forEach((v, k) => expect(Math.abs(r.tabela[k][coluna as keyof typeof norma] - v), `${coluna}, ano ${k + 1}`).toBeLessThanOrEqual(1));
    }
    expect(r.tabela.at(-1)).toMatchObject({ passivoFinal: 0, direitoDeUsoFinal: 0 });
  });
  it('postecipado: juros + passivo inicial = pagamentos; circulante + não circulante = passivo', () => {
    const r = arrendamento({ parcela: 10000, periodos: 36, porAno: 12, taxaAa: 0.13, pagamento: 'fim' });
    expect(r.passivoInicial + r.totalJuros).toBeCloseTo(360000, 1);
    expect(r.passivoCirculante + r.passivoNaoCirculante).toBeCloseTo(r.passivoInicial, 2);
    expect(r.passivoNaoCirculante).toBe(r.tabela[11].passivoFinal);
  });
  it('antecipado: o circulante inclui a parcela que vence em 12 meses e nunca fica negativo', () => {
    // Exemplo 13 da IFRS 16: depois da 2ª parcela restam 8, e o valor presente delas no ano 1 é 323.160,64.
    const anual = arrendamento({ parcela: 50000, periodos: 10, porAno: 1, taxaAa: 0.05, pagamento: 'inicio' });
    expect(anual.passivoNaoCirculante).toBeCloseTo((50000 * (1 - 1.05 ** -8)) / 0.05, 2);
    expect(anual.passivoCirculante).toBeCloseTo(355391.08 - 323160.64, 2);
    for (const [periodos, porAno] of [[1, 1], [2, 1], [3, 1], [12, 12], [13, 12], [14, 12], [36, 12], [8, 4]]) {
      const r = arrendamento({ parcela: 1000, periodos, porAno, taxaAa: 0.13, pagamento: 'inicio' });
      const i = 1.13 ** (1 / porAno) - 1;
      const restantes = Math.max(0, periodos - 1 - porAno);
      expect(r.passivoNaoCirculante, `${periodos}/${porAno}`).toBeCloseTo((1000 * (1 - (1 + i) ** -restantes)) / i, 2);
      expect(r.passivoCirculante, `${periodos}/${porAno}`).toBeGreaterThanOrEqual(0);
      expect(r.passivoCirculante + r.passivoNaoCirculante).toBeCloseTo(r.passivoInicial, 2);
    }
  });
});

describe('Poupança', () => {
  // SGS 195 (portaldefinancas.com, "Poupança diária, nova regra", 2024): crédito em 01/02, 01/03 e 01/04/2024.
  const rendimentos = [{ data: d('2024-01-01'), taxa: 0.5879 }, { data: d('2024-02-01'), taxa: 0.5079 }, { data: d('2024-03-01'), taxa: 0.5333 }];
  it('capitaliza só meses completos', () => {
    const r = poupanca({ valor: 1500, deposito: d('2024-01-01'), resgate: d('2024-04-20'), rendimentos });
    expect(r.mesesCompletos).toBe(3);
    expect(r.valorFinal).toBe(1524.57); // 1.500 × 1,005879 × 1,005079 × 1,005333
  });
  it('ano de 2024 inteiro: 7,0321%, com o acumulado mês a mês', () => {
    // TRT da 9ª Região, "Tabela de rendimentos da poupança" (dados do Banco Central), 2024.
    const mensal = [0.5879, 0.5079, 0.5333, 0.6028, 0.5874, 0.5367, 0.5743, 0.5711, 0.5678, 0.5982, 0.5652, 0.5826];
    const acumulado = [0.5879, 1.0988, 1.6379, 2.2506, 2.8512, 3.4032, 3.9971, 4.591, 5.1849, 5.8141, 6.4122, 7.0321];
    const r = poupanca({ valor: 1_000_000, deposito: d('2024-01-01'), resgate: d('2025-01-01'), rendimentos: mensal.map((taxa, k) => ({ data: new Date(2024, k, 1), taxa })) });
    expect(r.composicao).toHaveLength(12);
    r.composicao.forEach((c, k) => expect((c.saldo / 1_000_000 - 1) * 100).toBeCloseTo(acumulado[k], 4));
    expect(r.valorFinal).toBeCloseTo(1_070_321, -1);
  });
  it('TR de janeiro/2024 (0,0875%) + 0,5% dá o rendimento publicado', () => {
    expect((1.000875 * 1.005 - 1) * 100).toBeCloseTo(0.5879, 4);
  });
  it('depósito nos dias 29, 30 e 31 conta do dia 1º seguinte', () => {
    const r = poupanca({ valor: 1000, deposito: d('2023-12-30'), resgate: d('2024-02-01'), rendimentos });
    expect(r.mesesCompletos).toBe(1);
    expect(r.valorFinal).toBe(1005.88);
  });
  it('resgate antes do aniversário não rende', () => {
    expect(poupanca({ valor: 1000, deposito: d('2024-01-10'), resgate: d('2024-02-09'), rendimentos }).rendimento).toBe(0);
  });
});

describe('Renda fixa líquida', () => {
  it('IR regressivo (Lei 11.033/2004) e IOF (Decreto 6.306/2007)', () => {
    expect([180, 181, 360, 361, 720, 721].map(aliquotaIrRendaFixa)).toEqual([0.225, 0.2, 0.2, 0.175, 0.175, 0.15]);
    expect([1, 15, 29, 30].map(aliquotaIof)).toEqual([0.96, 0.5, 0.03, 0]);
  });
  it('R$ 10.000 a 13,65% por 252 dias úteis: líquido de R$ 11.126 com IR de 17,5%', () => {
    const r = rendaFixaLiquida({ valor: 10000, aplicacao: d('2025-01-02'), resgate: d('2026-01-02'), taxaBrutaAa: 0.1365, cdiAa: 0.1365 });
    // calculadoradeinvestimentos.com.br usa o mesmo CDB: rendimento bruto de R$ 1.365 em um ano.
    expect(r.valorBruto).toBeCloseTo(10000 * Math.pow(1.1365, r.diasUteis / 252), 2);
    expect(r.aliquotaIr).toBe(0.175); // 365 dias corridos: faixa de 361 a 720
    expect(r.pctCdiBruto).toBeCloseTo(1, 10);
    expect(r.valorLiquido).toBeCloseTo(r.valorBruto - r.ir, 10);
  });
  it('CDB prefixado da B3: R$ 10.000 a 12% por um ano = R$ 10.990 líquidos', () => {
    // B3, caderno "CDB": bruto de R$ 11.200, IR de 17,5% sobre R$ 1.200 e total de R$ 10.990.
    const r = rendaFixaLiquida({ valor: 10000, aplicacao: d('2025-01-02'), resgate: d('2026-01-02'), taxaBrutaAa: 0.12 });
    expect(r).toMatchObject({ diasUteis: 252, aliquotaIr: 0.175, iof: 0, valorBruto: 11200, ir: 210, valorLiquido: 10990 });
  });
  it('a taxa bruta equivalente de um ano é a isenta ÷ (1 − IR)', () => {
    // clubedospoupadores.com.br, "CDB pré equivalente": LCI de 10% ÷ (1 − IR). A 17,5%: 12,12%.
    const r = rendaFixaLiquida({ valor: 10000, aplicacao: d('2025-01-02'), resgate: d('2026-01-02'), taxaBrutaAa: 0.12, taxaIsentaAa: 0.1 });
    expect(r.taxaBrutaEquivalenteAa).toBeCloseTo(0.1 / 0.825, 10);
  });
  it('a taxa bruta equivalente empata com a isenta', () => {
    const base = { valor: 1e6, aplicacao: d('2025-01-02'), resgate: d('2027-01-04') };
    const r = rendaFixaLiquida({ ...base, taxaBrutaAa: 0.13, taxaIsentaAa: 0.115 });
    const empate = rendaFixaLiquida({ ...base, taxaBrutaAa: r.taxaBrutaEquivalenteAa! });
    expect(empate.valorLiquido).toBeCloseTo(r.valorIsento!, 1);
  });
});

describe('NTN-B e LFT em reais', () => {
  // Tesouro Nacional, "Metodologia de Cálculo dos Títulos Públicos Federais", exemplos de 21/05/2008.
  it('NTN-B 15/08/2010 a 8,29%: cotação 97,0813 e preço 1.678,012540', () => {
    const r = tituloVna({ tipo: 'NTNB', liquidacao: d('2008-05-21'), vencimento: d('2010-08-15'), taxaAa: 0.0829, vna: 1728.461136 });
    expect(r.fluxos!.map(f => f.diasUteis)).toEqual([61, 190, 314, 439, 564]);
    expect(r.fluxos!.map(f => f.fluxoBase100)).toEqual([2.956301, 2.956301, 2.956301, 2.956301, 102.956301]);
    expect(r.cotacao * 100).toBeCloseTo(97.0813, 8);
    expect(r.preco).toBeCloseTo(1678.01254, 5);
  });
  it('LFT 07/03/2014 a −0,02%: cotação 100,1158 e preço 3.455,2118', () => {
    const r = tituloVna({ tipo: 'LFT', liquidacao: d('2008-05-21'), vencimento: d('2014-03-07'), taxaAa: -0.0002, vna: 3451.2153 });
    expect(r.diasUteisVencimento).toBe(1459);
    expect(r.cotacao * 100).toBeCloseTo(100.1158, 8);
    expect(r.preco).toBeCloseTo(3455.2118, 3);
  });
  it('cupom semestral de R$ 51,053144 com VNA de 1.726,926459', () => {
    expect(tituloVna({ tipo: 'NTNB', liquidacao: d('2008-05-15'), vencimento: d('2010-08-15'), taxaAa: 0.08, vna: 1726.926459 }).cupomSemestral).toBeCloseTo(51.053144, 5);
  });
});

describe('Projeto: TIR modificada, payback e índice de lucratividade', () => {
  it('MTIR do Excel: 13%, −5% e 13%', () => {
    // Microsoft, função MTIR.
    const f = [-120000, 39000, 30000, 21000, 37000, 46000];
    expect(tirModificada(f, 0.1, 0.12)).toBeCloseTo(0.13, 2);
    expect(tirModificada(f.slice(0, 4), 0.1, 0.12)).toBeCloseTo(-0.05, 2);
    expect(tirModificada(f, 0.1, 0.14)).toBeCloseTo(0.13, 2);
  });
  it('payback simples e descontado, VPL e IL', () => {
    const r = projeto({ investimento: 1000, fluxos: [500, 400, 300, 100], taxaMinima: 0.1 });
    // Exemplo clássico de livro-texto (Brigham e Ehrhardt, projeto S): VPL 78,82, TIR 14,49%, payback 2,33 e descontado 2,95 anos.
    expect(r.vpl).toBe(78.82);
    expect(r.tir).toBeCloseTo(0.1449, 4);
    expect(r.paybackSimples).toBeCloseTo(2.33, 2);
    expect(r.paybackDescontado).toBeCloseTo(2.95, 2);
    expect(r.indiceLucratividade).toBeCloseTo(1.0788, 4);
  });
  it('fluxo com duas trocas de sinal não devolve uma TIR qualquer', () => {
    const r = projeto({ investimento: 100, fluxos: [230, -132], taxaMinima: 0.1 });
    expect(r.tir).toBeUndefined();
    expect(r.avisoTir).toMatch(/2 vezes/);
  });
});
