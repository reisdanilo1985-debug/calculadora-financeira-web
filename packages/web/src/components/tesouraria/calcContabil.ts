/**
 * Cálculos de débitos, contábeis, de crédito, de aplicações e de projetos.
 * Mesmo formulário declarativo da Tesouraria; aqui o resultado também declara
 * rótulos, formatos, fórmula e fonte, usados na tela e nos arquivos exportados.
 */

import { fmtBRL, fmtInt, fmtNum, fmtPct } from '@/lib/formatacao';
import { exibirSeData } from '@/lib/utils';
import { CalcDef, FieldDef, Saida, int, listaValores, money, pct, premiseFromCurve } from './calcConfig';

// ── Datas padrão (relógio local) ─────────────────────────────────────────────
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Hoje deslocado em meses (e, se pedido, em um dia fixo do mês). */
const emMeses = (meses: number, dia?: number) => () => {
  const h = new Date();
  const alvo = new Date(h.getFullYear(), h.getMonth() + meses, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return iso(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(dia ?? h.getDate(), ultimo)));
};
const hoje = emMeses(0);

const data = (key: string, label: string, padrao: () => string, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, kind: 'date', default: padrao, obrigatorio: true, ...extra });
const valor = (key: string, label: string, padrao: number | undefined, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, kind: 'money', default: padrao, obrigatorio: true, ...extra });
const taxa = (key: string, label: string, padrao: number | undefined, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, kind: 'percent', default: padrao, obrigatorio: true, ...extra });
const inteiro = (key: string, label: string, padrao: number | undefined, extra: Partial<FieldDef> = {}): FieldDef => ({ key, label, kind: 'int', default: padrao, obrigatorio: true, ...extra });
const opcional = { obrigatorio: false, optional: true } as const;

const PERIODICIDADE = [
  { label: 'Mensal', value: '12' }, { label: 'Trimestral', value: '4' }, { label: 'Semestral', value: '2' }, { label: 'Anual', value: '1' },
];
const NOME_PERIODO: Record<string, string> = { 12: 'mês', 4: 'trimestre', 2: 'semestre', 1: 'ano' };

const p = (x: number, casas = 2) => fmtPct(x * 100, casas);
const r$ = (x: number) => fmtBRL(x);
const AVISO: Saida = { avisoFonte: ['Aviso da fonte', 'texto'] };

export const INDICES_CORRECAO = [
  { label: 'IPCA', value: 'IPCA' }, { label: 'INPC', value: 'INPC' }, { label: 'IPCA-E', value: 'IPCA_E' }, { label: 'IPCA-15', value: 'IPCA_15' },
  { label: 'IGP-M', value: 'IGPM' }, { label: 'IGP-DI', value: 'IGP_DI' }, { label: 'IPC-Fipe', value: 'IPC_FIPE' }, { label: 'INCC', value: 'INCC' },
  { label: 'TR', value: 'TR' }, { label: 'Sem correção', value: 'SEM' },
];

// ─────────────────────────────── Débitos e contábil ───────────────────────────────

export const GRUPOS_CONTABIL = ['Débitos', 'Contábil'] as const;

export const CALCULADORES_CONTABIL: CalcDef[] = [
  {
    nome: 'tributo-atraso',
    titulo: 'Tributo federal em atraso',
    grupo: 'Débitos',
    descricao: 'Multa de mora e juros pela Selic para guia federal vencida, como na tabela da Receita Federal.',
    fields: [
      valor('valor', 'Valor do tributo (R$)', 10000),
      data('vencimento', 'Vencimento', emMeses(-4, 20)),
      data('pagamento', 'Data do pagamento', hoje, { help: 'Os juros do mês do pagamento são sempre 1%.' }),
    ],
    buildBody: v => ({ valor: money(v.valor), vencimento: v.vencimento, pagamento: v.pagamento }),
    principal: 'total',
    saida: {
      total: ['Total a pagar', 'moeda'], principal: ['Tributo', 'moeda'], multa: ['Multa de mora', 'moeda'], juros: ['Juros de mora', 'moeda'],
      diasAtraso: ['Dias de atraso', 'inteiro'], multaPercentual: ['Multa (%)', 'pct'], jurosPercentual: ['Juros (%)', 'pct'], ...AVISO,
      composicao: ['Juros mês a mês', 'texto'], 'composicao.mes': ['Mês', 'texto'], 'composicao.taxa': ['Selic do mês', 'pct'], 'composicao.acumulado': ['Soma', 'pct'],
    },
    formula: 'Multa = 0,33% por dia de atraso, até 20%. Juros = soma das Selic mensais, do mês seguinte ao vencimento até o mês anterior ao pagamento, + 1% no mês do pagamento. Os juros não incidem sobre a multa.',
    fonte: 'Lei 9.430/1996, art. 61; Selic mensal do Banco Central (SGS 4390), a mesma da tabela da Receita Federal.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: `Pagar em ${exibirSeData(b.pagamento)} custa ${r$(r.total)}: ${r$(r.principal)} de tributo, ${r$(r.multa)} de multa (${p(r.multaPercentual)}) e ${r$(r.juros)} de juros (${p(r.jurosPercentual)}).`,
      criterio: 'Cálculo de lei, sem estimativa. Pagamento espontâneo: multa de ofício, parcelamento e reduções de programas especiais seguem outra conta.',
      pontes: [
        { eixo: 'caixa', texto: r.multaPercentual < 0.2 ? `A multa ainda sobe 0,33% por dia, ou ${r$(r.principal * 0.0033)}, até chegar a 20%.` : 'A multa já chegou ao teto de 20%; daqui em diante só os juros crescem, na virada de cada mês.' },
      ],
    }),
  },
  {
    nome: 'debito-judicial',
    titulo: 'Débito judicial',
    grupo: 'Débitos',
    descricao: 'Correção, juros, multa e honorários, com a mudança de regime da Lei 14.905/2024.',
    fields: [
      valor('valor', 'Valor original (R$)', 100000),
      data('dataValor', 'Data do valor', emMeses(-36, 10), { help: 'Mês em que a correção começa.' }),
      data('inicioJuros', 'Início dos juros', () => '', { ...opcional, help: 'Citação ou vencimento. Vazio: a data do valor.' }),
      data('dataFinal', 'Atualizar até', emMeses(-1, 10)),
      { key: 'indice', label: 'Índice de correção', kind: 'select', default: 'IPCA', options: INDICES_CORRECAO },
      {
        key: 'regimeJuros', label: 'Juros de mora', kind: 'select', default: 'misto',
        options: [
          { label: '1% a.m. e taxa legal após 29/08/2024', value: 'misto' },
          { label: '1% ao mês no período todo', value: 'um-por-cento' },
          { label: 'Só taxa legal, a partir de 30/08/2024', value: 'taxa-legal' },
          { label: 'Sem juros', value: 'sem-juros' },
        ],
      },
      taxa('multa', 'Multa (%)', undefined, { ...opcional, help: 'Cumprimento de sentença sem pagamento no prazo: 10% (CPC, art. 523).' }),
      taxa('honorarios', 'Honorários (%)', undefined, opcional),
    ],
    buildBody: v => ({
      valor: money(v.valor), dataValor: v.dataValor, dataFinal: v.dataFinal, inicioJuros: v.inicioJuros || undefined,
      indice: v.indice, regimeJuros: v.regimeJuros, multa: pct(v.multa), honorarios: pct(v.honorarios),
    }),
    principal: 'total',
    saida: {
      total: ['Total atualizado', 'moeda'], valorOriginal: ['Valor original', 'moeda'], valorCorrigido: ['Valor corrigido', 'moeda'], juros: ['Juros', 'moeda'],
      subtotal: ['Corrigido + juros', 'moeda'], multa: ['Multa', 'moeda'], honorarios: ['Honorários', 'moeda'], fatorCorrecao: ['Fator de correção', 'fator'],
      jurosPercentual: ['Juros (%)', 'pct'], jurosUmPorCento: ['Juros de 1% ao mês (%)', 'pct'], jurosTaxaLegal: ['Juros da taxa legal (%)', 'pct'], ...AVISO,
      correcaoMensal: ['Correção mês a mês', 'texto'], 'correcaoMensal.mes': ['Mês', 'texto'], 'correcaoMensal.variacao': ['Índice', 'pct'], 'correcaoMensal.fatorAcumulado': ['Fator acumulado', 'fator'],
      taxaLegalMensal: ['Taxa legal mês a mês', 'texto'], 'taxaLegalMensal.mes': ['Mês', 'texto'], 'taxaLegalMensal.taxaDoMes': ['Taxa do mês', 'pct'], 'taxaLegalMensal.dias': ['Dias', 'inteiro'],
      'taxaLegalMensal.diasDoMes': ['Dias do mês', 'inteiro'], 'taxaLegalMensal.taxaAplicada': ['Taxa aplicada', 'pct'],
    },
    formula: 'Corrigido = valor × Π (1 + índice do mês), do mês do valor ao mês anterior à atualização. Juros simples sobre o corrigido. Multa e honorários, cada um sobre (corrigido + juros).',
    fonte: 'Código Civil, arts. 389 e 406 (Lei 14.905/2024); Resolução CMN 5.171/2024; CPC, art. 523. Índices do Banco Central (SGS). A sentença ou a tabela do tribunal pode mandar outra regra.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: `O débito de ${r$(r.valorOriginal)} está em ${r$(r.total)}: ${r$(r.valorCorrigido - r.valorOriginal)} de correção, ${r$(r.juros)} de juros${r.multa + r.honorarios > 0 ? ` e ${r$(r.multa + r.honorarios)} de multa e honorários` : ''}.`,
      criterio: 'Confira no título ou na sentença o índice, o início dos juros e a base da multa. Este cálculo usa a regra geral da lei civil.',
      pontes: [
        { eixo: 'caixa', texto: `Para a contingência, o valor de hoje é ${r$(r.subtotal)} antes de multa e honorários.` },
        ...(b.regimeJuros === 'misto' ? [{ eixo: 'custo' as const, texto: `Desde 30/08/2024 os juros seguem a taxa legal: ${p(r.jurosTaxaLegal)} acumulados, contra ${p(r.jurosUmPorCento)} do período a 1% ao mês.` }] : []),
      ],
    }),
  },
  {
    nome: 'taxa-legal',
    titulo: 'Juros da taxa legal',
    grupo: 'Débitos',
    descricao: 'Juros do art. 406 do Código Civil a partir de 30/08/2024, com a taxa que o Banco Central publica.',
    fields: [
      valor('valor', 'Valor corrigido (R$)', 100000, { help: 'Os juros incidem sobre o valor já corrigido.' }),
      data('inicio', 'Início dos juros', emMeses(-12)),
      data('fim', 'Calcular até', hoje),
    ],
    buildBody: v => ({ valor: money(v.valor), inicio: v.inicio, fim: v.fim }),
    principal: 'total',
    saida: {
      total: ['Total com juros', 'moeda'], principal: ['Valor corrigido', 'moeda'], juros: ['Juros', 'moeda'], jurosPercentual: ['Juros (%)', 'pct'], dias: ['Dias corridos', 'inteiro'], ...AVISO,
      composicao: ['Taxa legal mês a mês', 'texto'], 'composicao.mes': ['Mês', 'texto'], 'composicao.taxaDoMes': ['Taxa do mês', 'pct'], 'composicao.dias': ['Dias', 'inteiro'],
      'composicao.diasDoMes': ['Dias do mês', 'inteiro'], 'composicao.taxaAplicada': ['Taxa aplicada', 'pct'],
    },
    formula: 'Taxa do mês = fator Selic ÷ fator IPCA-15, ambos do mês anterior, − 1, com mínimo de zero. Juros = soma simples das taxas; mês quebrado entra por dias corridos ÷ dias do mês.',
    fonte: 'Código Civil, art. 406 (Lei 14.905/2024); Resolução CMN 5.171/2024; taxa legal do Banco Central (SGS 29543).',
    decidir: (_b, r) => ({
      sinal: 'info',
      frase: `Juros de ${r$(r.juros)} em ${fmtInt(r.dias)} dias (${p(r.jurosPercentual)}), total de ${r$(r.total)}.`,
      criterio: 'Juros simples pela taxa publicada. A correção monetária é outra conta: use o débito judicial para as duas juntas.',
      pontes: [{ eixo: 'custo', texto: `No mesmo período, 1% ao mês daria cerca de ${p(r.dias / 30 / 100)}.` }],
    }),
  },
  {
    nome: 'custo-amortizado',
    titulo: 'Custo amortizado (CPC 48)',
    grupo: 'Contábil',
    descricao: 'Taxa efetiva com os custos de captação e a tabela de apropriação período a período.',
    fields: [
      valor('principal', 'Valor da captação (R$)', 10000000),
      valor('custosTransacao', 'Custos de captação (R$)', 250000, { help: 'Comissões, advogados, registro: só os incrementais.' }),
      taxa('taxaContratualAa', 'Taxa contratual a.a. (%)', 14),
      { key: 'porAno', label: 'Periodicidade', kind: 'select', default: '12', options: PERIODICIDADE },
      inteiro('periodos', 'Número de períodos', 36),
      { key: 'sistema', label: 'Pagamento', kind: 'select', default: 'bullet', options: [{ label: 'Juros no período, principal no fim', value: 'bullet' }, { label: 'SAC', value: 'sac' }, { label: 'Price', value: 'price' }] },
    ],
    buildBody: v => ({ principal: money(v.principal), custosTransacao: money(v.custosTransacao), taxaContratualAa: pct(v.taxaContratualAa), porAno: int(v.porAno), periodos: int(v.periodos), sistema: v.sistema }),
    principal: 'valorInicial',
    saida: {
      valorInicial: ['Reconhecimento inicial', 'moeda'], taxaEfetivaAnual: ['Taxa efetiva a.a.', 'pct'], taxaEfetivaPeriodo: ['Taxa efetiva do período', 'pct'], taxaContratualAnual: ['Taxa contratual a.a.', 'pct'],
      totalDespesa: ['Despesa financeira total', 'moeda'], totalJurosContratuais: ['Juros do contrato', 'moeda'], custosTransacao: ['Custos apropriados', 'moeda'],
      tabela: ['Tabela de apropriação', 'texto'], 'tabela.periodo': ['Período', 'inteiro'], 'tabela.saldoInicial': ['Saldo inicial', 'moeda'], 'tabela.despesaFinanceira': ['Despesa financeira', 'moeda'],
      'tabela.jurosContratuais': ['Juros do contrato', 'moeda'], 'tabela.custoApropriado': ['Custo apropriado', 'moeda'], 'tabela.pagamento': ['Pagamento', 'moeda'], 'tabela.saldoFinal': ['Saldo final', 'moeda'],
    },
    formula: 'Taxa efetiva: a que iguala os pagamentos do contrato ao valor recebido, líquido dos custos. Despesa do período = saldo inicial × taxa efetiva. Taxa do período = (1 + taxa a.a.)^(1/períodos por ano) − 1.',
    fonte: 'CPC 48 (IFRS 9), itens 5.4.1 e B5.4.1 a B5.4.8. Método conferido com o exemplo B.26 do guia de implementação da IFRS 9.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: `Reconheça a dívida por ${r$(r.valorInicial)} e aproprie a ${p(r.taxaEfetivaAnual)} a.a., contra ${p(r.taxaContratualAnual)} do contrato.`,
      criterio: 'Vale para taxa prefixada e pagamentos iguais em intervalos iguais. Dívida pós-fixada pede atualizar a taxa a cada data.',
      pontes: [
        { eixo: 'custo', texto: `Os custos de ${r$(r.custosTransacao)} viram despesa ao longo de ${fmtInt(b.periodos)} períodos: ${r$(r.tabela[0].custoApropriado)} no primeiro.` },
        { eixo: 'capital', texto: 'O saldo contábil fica abaixo do saldo do contrato até o vencimento. Confira qual dos dois o covenant usa.' },
      ],
    }),
  },
  {
    nome: 'arrendamento',
    titulo: 'Arrendamento (CPC 06)',
    grupo: 'Contábil',
    descricao: 'Passivo de arrendamento, direito de uso, juros e depreciação período a período.',
    fields: [
      valor('parcela', 'Pagamento por período (R$)', 50000),
      { key: 'porAno', label: 'Periodicidade', kind: 'select', default: '12', options: PERIODICIDADE },
      inteiro('periodos', 'Número de períodos', 60, { help: 'Inclua a renovação se for razoavelmente certa.' }),
      taxa('taxaAa', 'Taxa incremental a.a. (%)', 14),
      { key: 'pagamento', label: 'Pagamento', kind: 'select', default: 'fim', options: [{ label: 'No fim do período', value: 'fim' }, { label: 'No início do período', value: 'inicio' }] },
      valor('custosDiretos', 'Custos diretos iniciais (R$)', undefined, opcional),
      valor('incentivos', 'Incentivos recebidos (R$)', undefined, opcional),
      valor('restauracao', 'Restauração, a valor presente (R$)', undefined, opcional),
      inteiro('periodosDepreciacao', 'Prazo de depreciação (períodos)', undefined, { ...opcional, help: 'Vazio: o prazo do contrato.' }),
    ],
    buildBody: v => ({
      parcela: money(v.parcela), porAno: int(v.porAno), periodos: int(v.periodos), taxaAa: pct(v.taxaAa), pagamento: v.pagamento,
      custosDiretos: money(v.custosDiretos), incentivos: money(v.incentivos), restauracao: money(v.restauracao), periodosDepreciacao: int(v.periodosDepreciacao),
    }),
    principal: 'passivoInicial',
    saida: {
      passivoInicial: ['Passivo de arrendamento', 'moeda'], direitoDeUso: ['Direito de uso', 'moeda'], passivoCirculante: ['Passivo circulante', 'moeda'], passivoNaoCirculante: ['Passivo não circulante', 'moeda'],
      depreciacaoPeriodo: ['Depreciação por período', 'moeda'], pagoNaData: ['Pago no início', 'moeda'], totalJuros: ['Juros totais', 'moeda'], totalPagamentos: ['Pagamentos totais', 'moeda'], taxaPeriodo: ['Taxa do período', 'pct'],
      tabela: ['Movimentação por período', 'texto'], 'tabela.periodo': ['Período', 'inteiro'], 'tabela.passivoInicial': ['Passivo inicial', 'moeda'], 'tabela.pagamento': ['Pagamento', 'moeda'], 'tabela.juros': ['Juros', 'moeda'],
      'tabela.passivoFinal': ['Passivo final', 'moeda'], 'tabela.depreciacao': ['Depreciação', 'moeda'], 'tabela.direitoDeUsoFinal': ['Direito de uso final', 'moeda'], 'tabela.despesaTotal': ['Despesa total', 'moeda'],
    },
    formula: 'Passivo = Σ pagamentos futuros ÷ (1 + taxa)^t. Direito de uso = passivo + pago no início + custos diretos − incentivos + restauração. Depreciação linear; juros = saldo × taxa.',
    fonte: 'CPC 06 (R2) / IFRS 16, itens 23 a 32 e 36. Conferido com o exemplo ilustrativo 13 da IFRS 16.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: `Reconheça passivo de ${r$(r.passivoInicial)} e direito de uso de ${r$(r.direitoDeUso)}; no primeiro ${NOME_PERIODO[b.porAno]}, ${r$(r.tabela[0].juros)} de juros e ${r$(r.tabela[0].depreciacao)} de depreciação.`,
      criterio: 'Pagamentos fixos em intervalos iguais. Reajuste por índice remensura o passivo na data do reajuste, com os novos pagamentos.',
      pontes: [
        { eixo: 'capital', texto: `O passivo entra na dívida: ${r$(r.passivoCirculante)} no circulante e ${r$(r.passivoNaoCirculante)} no não circulante.` },
        { eixo: 'custo', texto: `A despesa do início (${r$(r.tabela[0].despesaTotal)}) supera o pagamento quando os juros pesam mais; no fim, inverte.` },
      ],
    }),
  },
];

// ─────────────────────────────── Crédito, aplicações e projetos (Tesouraria) ───────────────────────────────

export const GRUPOS_CREDITO = ['Crédito', 'Aplicações', 'Projetos'] as const;

const acha = (termo: string) => (v: Record<string, any>) => v.acharTermo !== termo;

export const CALCULADORES_CREDITO: CalcDef[] = [
  {
    nome: 'financiamento',
    titulo: 'Financiamento com prestações fixas',
    grupo: 'Crédito',
    descricao: 'Acha a parcela, a taxa, o prazo ou o valor financiado, como na Calculadora do Cidadão.',
    fields: [
      { key: 'acharTermo', label: 'O que calcular', kind: 'select', default: 'parcela', options: [{ label: 'Parcela', value: 'parcela' }, { label: 'Taxa de juros', value: 'taxa' }, { label: 'Prazo', value: 'prazo' }, { label: 'Valor financiado', value: 'valor' }] },
      valor('valor', 'Valor financiado (R$)', 50000, { showIf: acha('valor') }),
      valor('parcela', 'Parcela mensal (R$)', 1500, { showIf: acha('parcela') }),
      taxa('taxa', 'Taxa ao mês (%)', 1.5, { showIf: acha('taxa') }),
      inteiro('prazo', 'Número de meses', 48, { showIf: acha('prazo') }),
    ],
    buildBody: v => ({
      acharTermo: v.acharTermo, valor: v.acharTermo === 'valor' ? undefined : money(v.valor), parcela: v.acharTermo === 'parcela' ? undefined : money(v.parcela),
      taxa: v.acharTermo === 'taxa' ? undefined : pct(v.taxa), prazo: v.acharTermo === 'prazo' ? undefined : int(v.prazo),
    }),
    principal: 'parcela',
    saida: {
      parcela: ['Parcela', 'moeda'], valor: ['Valor financiado', 'moeda'], taxaMensal: ['Taxa ao mês', 'pct'], taxaAnual: ['Taxa ao ano', 'pct'], prazo: ['Prazo (meses)', 'inteiro'], prazoExato: ['Prazo exato (meses)', 'numero'],
      totalPago: ['Total pago', 'moeda'], totalJuros: ['Juros totais', 'moeda'],
    },
    formula: 'Valor = parcela × (1 − (1 + i)^−n) ÷ i, resolvida para o termo escolhido. Primeira parcela um mês depois.',
    fonte: 'Mesma convenção de "Financiamento com prestações fixas" da Calculadora do Cidadão, do Banco Central.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: b.acharTermo === 'taxa' ? `A taxa embutida é de ${p(r.taxaMensal, 4)} ao mês, ou ${p(r.taxaAnual)} ao ano.`
        : b.acharTermo === 'prazo' ? `São ${fmtInt(r.prazo)} parcelas de ${r$(r.parcela)}${r.prazoExato ? `, a última menor (prazo exato de ${fmtNum(r.prazoExato)} meses)` : ''}.`
        : b.acharTermo === 'valor' ? `Essa parcela financia ${r$(r.valor)}.`
        : `A parcela é de ${r$(r.parcela)} por ${fmtInt(r.prazo)} meses.`,
      criterio: 'Só principal e juros. Tarifas, IOF e seguros entram no Custo Efetivo Total (CET).',
      pontes: [{ eixo: 'custo', texto: `Juros de ${r$(r.totalJuros)}, ou ${p(r.totalJuros / r.valor)} do valor financiado.` }],
    }),
  },
  {
    nome: 'cet',
    titulo: 'Custo Efetivo Total (CET)',
    grupo: 'Crédito',
    descricao: 'Taxa anual do empréstimo com tarifas, IOF e seguros, para comparar propostas de banco.',
    fields: [
      valor('valor', 'Valor do empréstimo (R$)', 100000),
      data('dataLiberacao', 'Data da liberação', hoje),
      data('dataPrimeiraParcela', 'Primeira parcela', emMeses(1)),
      inteiro('prazo', 'Número de parcelas', 24),
      { key: 'modo', label: 'O que a proposta informa', kind: 'select', default: 'taxa', options: [{ label: 'Taxa ao mês', value: 'taxa' }, { label: 'Valor da parcela', value: 'parcela' }] },
      taxa('taxa', 'Taxa ao mês (%)', 1.6, { showIf: v => v.modo !== 'parcela' }),
      valor('parcela', 'Parcela (R$)', undefined, { showIf: v => v.modo === 'parcela' }),
      valor('tarifas', 'Tarifas na liberação (R$)', undefined, opcional),
      valor('iof', 'IOF na liberação (R$)', undefined, opcional),
      valor('seguros', 'Seguros na liberação (R$)', undefined, opcional),
      valor('custoMensal', 'Custo em cada parcela (R$)', undefined, { ...opcional, help: 'Seguro ou tarifa cobrados todo mês, fora da parcela.' }),
    ],
    buildBody: v => ({
      valor: money(v.valor), dataLiberacao: v.dataLiberacao, dataPrimeiraParcela: v.dataPrimeiraParcela, prazo: int(v.prazo),
      ...(v.modo === 'parcela' ? { parcela: money(v.parcela) } : { taxa: pct(v.taxa) }),
      tarifas: money(v.tarifas), iof: money(v.iof), seguros: money(v.seguros), custoMensal: money(v.custoMensal),
    }),
    principal: 'custoTotal',
    saida: {
      cetAnual: ['CET ao ano', 'pct'], cetMensal: ['CET ao mês', 'pct'], taxaContratoAnual: ['Taxa do contrato a.a.', 'pct'], taxaContratoMensal: ['Taxa do contrato a.m.', 'pct'], valorLiberado: ['Valor que entra', 'moeda'],
      parcela: ['Parcela', 'moeda'], parcelaComCustos: ['Parcela com custos', 'moeda'], totalPago: ['Total pago', 'moeda'], custoTotal: ['Custo total', 'moeda'],
      fluxos: ['Fluxo do empréstimo', 'texto'], 'fluxos.data': ['Data', 'data'], 'fluxos.valor': ['Valor', 'moeda'],
    },
    formula: 'Valor que entra = Σ pagamentos ÷ (1 + CET)^(dias corridos ÷ 365).',
    fonte: 'Resolução CMN 4.881/2020 (antes, 3.517/2007). Conferido com o exemplo do Banco Central publicado pelo Ministério da Justiça.',
    decidir: (_b, r) => ({
      sinal: r.cetAnual - r.taxaContratoAnual > 0.05 ? 'amarelo' : 'info',
      frase: `O CET é de ${p(r.cetAnual)} ao ano, contra ${p(r.taxaContratoAnual)} da taxa do contrato.`,
      criterio: 'Atenção quando os custos acrescentam mais de 5 pontos ao ano à taxa do contrato.',
      pontes: [
        { eixo: 'custo', texto: 'Compare propostas pelo CET, com o mesmo prazo e o mesmo valor.' },
        { eixo: 'caixa', texto: `Entram ${r$(r.valorLiberado)} e saem ${r$(r.totalPago)}.` },
      ],
    }),
  },
  {
    nome: 'renda-fixa-liquida',
    titulo: 'Renda fixa líquida de impostos',
    grupo: 'Aplicações',
    descricao: 'Rendimento de CDB e Tesouro depois de IR e IOF, e a comparação com LCI e LCA.',
    fields: [
      valor('valor', 'Valor aplicado (R$)', 100000),
      data('aplicacao', 'Data da aplicação', hoje),
      data('resgate', 'Data do resgate', emMeses(24)),
      { key: 'modo', label: 'Rentabilidade', kind: 'select', default: 'cdi', options: [{ label: '% do CDI', value: 'cdi' }, { label: 'Taxa prefixada', value: 'pre' }] },
      taxa('pctCdi', '% do CDI', 110, { showIf: v => v.modo !== 'pre' }),
      taxa('taxaBrutaAa', 'Taxa a.a. (%)', 14, { showIf: v => v.modo === 'pre' }),
      taxa('cdiAa', 'CDI a.a. (%)', 14.4, { fonte: 'cdiAa', premise: s => s.escalares.cdiAa * 100, help: 'Mantido constante até o resgate.' }),
      taxa('pctIsenta', 'LCI ou LCA para comparar (% do CDI)', undefined, opcional),
    ],
    buildBody: v => {
      const cdi = pct(v.cdiAa)!;
      // % do CDI sobre a taxa diária (convenção B3), a mesma da Calculadora.
      const deCdi = (x: number | undefined) => (x === undefined ? undefined : Math.pow(1 + (Math.pow(1 + cdi, 1 / 252) - 1) * x, 252) - 1);
      return { valor: money(v.valor), aplicacao: v.aplicacao, resgate: v.resgate, cdiAa: cdi, taxaBrutaAa: v.modo === 'pre' ? pct(v.taxaBrutaAa) : deCdi(pct(v.pctCdi)), taxaIsentaAa: deCdi(pct(v.pctIsenta)) };
    },
    principal: 'valorLiquido',
    saida: {
      valorLiquido: ['Valor líquido', 'moeda'], rendimentoLiquido: ['Rendimento líquido', 'moeda'], valorAplicado: ['Valor aplicado', 'moeda'], valorBruto: ['Valor bruto', 'moeda'], ir: ['Imposto de renda', 'moeda'], iof: ['IOF', 'moeda'],
      aliquotaIr: ['Alíquota de IR', 'pct'], aliquotaIof: ['Alíquota de IOF', 'pct'], taxaLiquidaAa: ['Taxa líquida a.a.', 'pct'], pctCdiBruto: ['Bruto em % do CDI', 'pct'], pctCdiLiquido: ['Líquido em % do CDI', 'pct'],
      valorIsento: ['Valor da LCI ou LCA', 'moeda'], taxaBrutaEquivalenteAa: ['Taxa bruta que empata a.a.', 'pct'], melhor: ['Rende mais', 'texto'], diasCorridos: ['Dias corridos', 'inteiro'], diasUteis: ['Dias úteis', 'inteiro'],
    },
    formula: 'Bruto = valor × (1 + taxa)^(dias úteis ÷ 252). IOF sobre o rendimento até o 29º dia; IR sobre o que sobra: 22,5% até 180 dias, 20% até 360, 17,5% até 720 e 15% acima.',
    fonte: 'Lei 11.033/2004, art. 1º (IR); Decreto 6.306/2007 (IOF). LCI e LCA isentas para pessoa física. Confira a regra vigente na data do resgate.',
    decidir: (_b, r) => ({
      sinal: 'info',
      frase: `Sobram ${r$(r.valorLiquido)}: ${p(r.taxaLiquidaAa)} ao ano líquidos${r.pctCdiLiquido ? `, ou ${p(r.pctCdiLiquido, 1)} do CDI` : ''}.`,
      criterio: r.melhor ? `Comparação: ${r.melhor === 'isenta' ? 'a isenta' : 'a tributada'} rende mais neste prazo. Para empatar, a tributada precisa pagar ${p(r.taxaBrutaEquivalenteAa)} ao ano.` : 'Informe uma LCI ou LCA para comparar com a aplicação tributada.',
      pontes: [
        ...(r.melhor ? [{ eixo: 'caixa' as const, texto: `${r.melhor === 'isenta' ? 'A isenta' : 'A tributada'} entrega ${r$(Math.abs(r.valorIsento - r.valorLiquido))} a mais no resgate.` }] : []),
        { eixo: 'custo', texto: `O imposto leva ${r$(r.ir + r.iof)}. ${r.diasCorridos <= 720 ? 'Passar de 720 dias reduz o IR para 15%.' : 'A alíquota já é a menor, de 15%.'}` },
      ],
    }),
  },
  {
    nome: 'poupanca',
    titulo: 'Poupança',
    grupo: 'Aplicações',
    descricao: 'Rendimento da caderneta entre duas datas, pelos percentuais publicados pelo Banco Central.',
    fields: [
      valor('valor', 'Valor depositado (R$)', 10000),
      data('deposito', 'Data do depósito', emMeses(-13, 1), { help: 'A partir de 04/05/2012.' }),
      data('resgate', 'Data do resgate', emMeses(-1, 1)),
    ],
    buildBody: v => ({ valor: money(v.valor), deposito: v.deposito, resgate: v.resgate }),
    principal: 'valorFinal',
    saida: {
      valorFinal: ['Valor no resgate', 'moeda'], valorAplicado: ['Valor depositado', 'moeda'], rendimento: ['Rendimento', 'moeda'], rendimentoPercentual: ['Rendimento (%)', 'pct'], mesesCompletos: ['Meses completos', 'inteiro'], ...AVISO,
      composicao: ['Rendimento mês a mês', 'texto'], 'composicao.aniversario': ['Aniversário', 'data'], 'composicao.taxa': ['Rendimento', 'pct'], 'composicao.saldo': ['Saldo', 'moeda'],
    },
    formula: 'Saldo = depósito × Π (1 + rendimento do aniversário). Só meses completos rendem; depósito nos dias 29, 30 e 31 conta do dia 1º seguinte. Meta da Selic acima de 8,5%: TR + 0,5% ao mês; até 8,5%: TR + 70% da Selic.',
    fonte: 'Lei 8.177/1991, art. 12, e Lei 12.703/2012; rendimento do Banco Central (SGS 195).',
    decidir: (_b, r) => ({
      sinal: 'info',
      frase: `Rendeu ${r$(r.rendimento)} (${p(r.rendimentoPercentual)}) em ${fmtInt(r.mesesCompletos)} ${r.mesesCompletos === 1 ? 'mês completo' : 'meses completos'}.`,
      criterio: 'Valores já isentos de IR para pessoa física. Dias depois do último aniversário não rendem.',
      pontes: [{ eixo: 'caixa', texto: 'Resgatar antes do aniversário perde o rendimento do mês inteiro.' }],
    }),
  },
  {
    nome: 'depositos-regulares',
    titulo: 'Depósitos mensais',
    grupo: 'Aplicações',
    descricao: 'Acha o valor final, o depósito, a taxa ou o prazo de uma poupança mensal.',
    fields: [
      { key: 'acharTermo', label: 'O que calcular', kind: 'select', default: 'final', options: [{ label: 'Valor final', value: 'final' }, { label: 'Depósito mensal', value: 'deposito' }, { label: 'Taxa de juros', value: 'taxa' }, { label: 'Prazo', value: 'prazo' }] },
      valor('deposito', 'Depósito mensal (R$)', 1000, { showIf: acha('deposito') }),
      taxa('taxa', 'Taxa ao mês (%)', 0.9, { showIf: acha('taxa') }),
      inteiro('prazo', 'Número de meses', 120, { showIf: acha('prazo') }),
      valor('valorFinal', 'Valor final (R$)', 200000, { showIf: acha('final') }),
    ],
    buildBody: v => ({
      acharTermo: v.acharTermo, deposito: v.acharTermo === 'deposito' ? undefined : money(v.deposito), taxa: v.acharTermo === 'taxa' ? undefined : pct(v.taxa),
      prazo: v.acharTermo === 'prazo' ? undefined : int(v.prazo), valorFinal: v.acharTermo === 'final' ? undefined : money(v.valorFinal),
    }),
    principal: 'valorFinal',
    saida: {
      valorFinal: ['Valor final', 'moeda'], deposito: ['Depósito mensal', 'moeda'], taxaMensal: ['Taxa ao mês', 'pct'], taxaAnual: ['Taxa ao ano', 'pct'], prazo: ['Prazo (meses)', 'inteiro'], prazoExato: ['Prazo exato (meses)', 'numero'],
      totalDepositado: ['Total depositado', 'moeda'], rendimento: ['Rendimento', 'moeda'],
    },
    formula: 'Valor final = depósito × ((1 + i)^n − 1) ÷ i × (1 + i). Depósito no início de cada mês.',
    fonte: 'Mesma convenção de "Aplicação com depósitos regulares" da Calculadora do Cidadão, do Banco Central.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: b.acharTermo === 'deposito' ? `Deposite ${r$(r.deposito)} por mês para chegar a ${r$(r.valorFinal)}.`
        : b.acharTermo === 'taxa' ? `A taxa necessária é de ${p(r.taxaMensal, 4)} ao mês, ou ${p(r.taxaAnual)} ao ano.`
        : b.acharTermo === 'prazo' ? `Leva ${fmtInt(r.prazo)} meses${r.prazoExato ? ` (${fmtNum(r.prazoExato)} na conta exata)` : ''}.`
        : `Em ${fmtInt(r.prazo)} meses, o saldo é de ${r$(r.valorFinal)}.`,
      criterio: 'Taxa constante e sem impostos.',
      pontes: [{ eixo: 'capital', texto: `Do total, ${r$(r.totalDepositado)} saem do bolso e ${r$(r.rendimento)} são rendimento.` }],
    }),
  },
  {
    nome: 'titulo-vna',
    titulo: 'Preço de NTN-B e LFT em reais',
    grupo: 'Títulos públicos',
    descricao: 'Preço unitário pela metodologia do Tesouro: VNA da data × cotação.',
    fields: [
      { key: 'tipo', label: 'Título', kind: 'select', default: 'NTNB', options: [{ label: 'NTN-B (IPCA+ com juros semestrais)', value: 'NTNB' }, { label: 'NTN-B Principal (IPCA+)', value: 'NTNB-PRINCIPAL' }, { label: 'LFT (Selic)', value: 'LFT' }] },
      data('liquidacao', 'Data de liquidação', hoje),
      data('vencimento', 'Vencimento', () => '2035-05-15', { help: 'NTN-B vence no dia 15; LFT, no dia 1º de março ou setembro.' }),
      taxa('taxaReal', 'Taxa real a.a. (%)', 7, { negativo: true, showIf: v => v.tipo !== 'LFT', fonte: 'real', premise: premiseFromCurve('real', v => (new Date(v.vencimento).getTime() - new Date(v.liquidacao).getTime()) / 86400000 * 252 / 365.25) }),
      taxa('taxaLft', 'Ágio ou deságio a.a. (%)', 0.05, { negativo: true, showIf: v => v.tipo === 'LFT', help: 'Taxa sobre a Selic; negativa quando há ágio.' }),
      { key: 'vna', label: 'VNA na liquidação (R$)', kind: 'number', obrigatorio: true, help: 'Valor nominal atualizado do dia, publicado pela ANBIMA.' },
      { key: 'quantidade', label: 'Quantidade', kind: 'number', default: 1, obrigatorio: true },
    ],
    buildBody: v => ({ tipo: v.tipo, liquidacao: v.liquidacao, vencimento: v.vencimento, taxaAa: pct(v.tipo === 'LFT' ? v.taxaLft : v.taxaReal), vna: money(v.vna), quantidade: money(v.quantidade) }),
    principal: 'financeiro',
    saida: {
      preco: ['Preço unitário (R$)', 'numero'], cotacao: ['Cotação', 'pct'], financeiro: ['Valor da operação', 'moeda'], cupomSemestral: ['Cupom semestral por título (R$)', 'numero'], diasUteisVencimento: ['Dias úteis até o vencimento', 'inteiro'],
      fluxos: ['Fluxos em base 100', 'texto'], 'fluxos.data': ['Data', 'data'], 'fluxos.diasUteis': ['Dias úteis', 'inteiro'], 'fluxos.fluxoBase100': ['Fluxo', 'numero'], 'fluxos.valorPresente': ['Valor presente', 'numero'],
    },
    formula: 'Preço = VNA × cotação. Cotação = Σ fluxo ÷ (1 + taxa)^(dias úteis ÷ 252), em base 100 e truncada em 4 casas. Cupom da NTN-B = (1,06)^½ − 1 = 2,956301.',
    fonte: 'Tesouro Nacional, Metodologia de Cálculo dos Títulos Públicos Federais; testado com os exemplos do documento.',
    decidir: (b, r) => ({
      sinal: 'info',
      frase: `Cada título sai por R$ ${fmtNum(r.preco, 2)}, com cotação de ${p(r.cotacao, 4)} do VNA.`,
      criterio: 'Preço de referência para a taxa e o VNA digitados. O Tesouro Direto acrescenta a diferença entre compra e venda e a taxa de custódia.',
      pontes: [
        { eixo: 'caixa', texto: `A operação de ${fmtNum(b.quantidade ?? 1, 2)} título(s) soma ${r$(r.financeiro)}.` },
        { eixo: 'risco', texto: b.tipo === 'LFT' ? 'A LFT quase não oscila com a taxa: o VNA acompanha a Selic.' : 'Vender antes do vencimento deixa o preço sujeito à taxa real do dia.' },
      ],
    }),
  },
  {
    nome: 'projeto',
    titulo: 'Projeto: TIR modificada, payback e IL',
    grupo: 'Projetos',
    descricao: 'Fluxos em períodos iguais: VPL, TIR, TIR modificada, prazo de retorno e índice de lucratividade.',
    fields: [
      valor('investimento', 'Investimento inicial (R$)', 120000),
      { key: 'fluxos', label: 'Fluxos por período (R$)', kind: 'valores', default: '39.000; 30.000; 21.000; 37.000; 46.000', obrigatorio: true, help: 'Separe com ponto e vírgula. Saída leva sinal de menos.' },
      taxa('taxaMinima', 'Taxa mínima por período (%)', 10),
      taxa('taxaFinanciamento', 'Taxa de financiamento (%)', undefined, { ...opcional, help: 'Para a TIR modificada. Vazio: a taxa mínima.' }),
      taxa('taxaReinvestimento', 'Taxa de reinvestimento (%)', undefined, { ...opcional, help: 'Para a TIR modificada. Vazio: a taxa mínima.' }),
    ],
    buildBody: v => ({ investimento: money(v.investimento), fluxos: listaValores(v.fluxos), taxaMinima: pct(v.taxaMinima), taxaFinanciamento: pct(v.taxaFinanciamento), taxaReinvestimento: pct(v.taxaReinvestimento) }),
    principal: 'vpl',
    saida: {
      vpl: ['Valor presente líquido', 'moeda'], tir: ['TIR por período', 'pct'], tirModificada: ['TIR modificada', 'pct'], indiceLucratividade: ['Índice de lucratividade', 'numero'],
      paybackSimples: ['Payback (períodos)', 'numero'], paybackDescontado: ['Payback descontado (períodos)', 'numero'], avisoTir: ['Aviso sobre a TIR', 'texto'],
      tabela: ['Fluxo acumulado', 'texto'], 'tabela.periodo': ['Período', 'inteiro'], 'tabela.fluxo': ['Fluxo', 'moeda'], 'tabela.acumulado': ['Acumulado', 'moeda'], 'tabela.valorPresente': ['Valor presente', 'moeda'], 'tabela.acumuladoDescontado': ['Acumulado descontado', 'moeda'],
    },
    formula: 'TIR modificada = (entradas levadas ao fim pela taxa de reinvestimento ÷ saídas trazidas ao início pela taxa de financiamento)^(1/n) − 1. IL = valor presente dos fluxos ÷ investimento.',
    fonte: 'Mesma definição da função MTIR do Excel, testada com o exemplo da Microsoft.',
    decidir: (b, r) => ({
      sinal: r.vpl >= 0 ? 'verde' : 'vermelho',
      frase: `O projeto ${r.vpl >= 0 ? 'cria' : 'destrói'} ${r$(Math.abs(r.vpl))} de valor a ${p(b.taxaMinima)} por período; a TIR modificada é de ${p(r.tirModificada)}.`,
      criterio: 'Critério: VPL à taxa mínima. Verde quando é positivo.',
      pontes: [
        { eixo: 'capital', texto: `Cada real investido volta como ${fmtNum(r.indiceLucratividade, 2)} em valor presente.` },
        { eixo: 'caixa', texto: r.paybackDescontado !== undefined ? `O investimento se paga em ${fmtNum(r.paybackSimples, 2)} períodos, ou ${fmtNum(r.paybackDescontado, 2)} com o desconto.` : r.paybackSimples !== undefined ? `Paga-se em ${fmtNum(r.paybackSimples, 2)} períodos sem desconto; com desconto, não se paga no prazo.` : 'Os fluxos não devolvem o investimento no prazo.' },
      ],
    }),
  },
];

