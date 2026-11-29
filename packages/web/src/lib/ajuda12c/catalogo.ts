/**
 * Catálogo da ajuda da 12C — carregado sob demanda (import dinâmico → chunk próprio).
 * Textos próprios; os exemplos são inspirados nos casos auditados do guia HP 12C (páginas do PDF em `referencia`).
 * Cada item é autocontido (limpa registradores, define FIX/BEG/END/formato de data) e é conferido tecla a tecla
 * contra o motor em tests/ajuda12c.test.ts. Funções "em breve" (INT, PRICE, YTM, MEM, programação, SCI) ficam de fora.
 */
import type { CategoriaAjuda, ItemAjuda, PassoAjuda } from './tipos';

const s = (teclas: string, texto: string, visor?: string): PassoAjuda => ({ teclas: teclas.split(' '), texto, ...(visor ? { visor } : {}) });
const item = (
  id: string, categoria: CategoriaAjuda, titulo: string, resumo: string, sinonimos: string[], exemplo: string,
  passos: PassoAjuda[], visor: string, valor: number, descricao: string, referencia?: string,
): ItemAjuda => ({ id, titulo, categoria, resumo, sinonimos, exemplo, passos, resultado: { visor, valor, descricao }, ...(referencia ? { referencia } : {}) });

const LIMPA_FIN = s('f CLEAR_FIN f FIX2', 'Limpa os registradores financeiros e fixa 2 casas decimais.');
const LIMPA_REG = s('f CLEAR_REG f FIX2', 'Limpa todos os registradores e fixa 2 casas decimais.');
const LIMPA_SIG = s('f CLEAR_SIGMA f FIX2', 'Limpa os registradores estatísticos e fixa 2 casas decimais.');
const FIX = s('f FIX2', 'Fixa 2 casas decimais no visor.');

const FIN = 'Financiamento e prestações' as const;
const POU = 'Juros compostos e poupança' as const;
const FLX = 'Fluxo de caixa (VPL/TIR)' as const;
const AMO = 'Amortização' as const;
const DEP = 'Depreciação' as const;
const CAL = 'Calendário' as const;
const EST = 'Estatística' as const;
const PCT = 'Percentuais e desconto' as const;
const TAX = 'Taxas (12× / 12÷)' as const;
const OPS = 'Operações e pilha' as const;

const ESTAT_DADOS = [
  s('32 ENTER 17000 SIGMA+', 'Primeiro par: o valor de Y (horas), ENTER, o valor de X (vendas) e Σ+.', '1,00'),
  s('40 ENTER 25000 SIGMA+ 45 ENTER 26000 SIGMA+ 40 ENTER 20000 SIGMA+', 'Mais três pares, cada um terminado em Σ+.', '4,00'),
  s('38 ENTER 21000 SIGMA+ 50 ENTER 28000 SIGMA+ 35 ENTER 15000 SIGMA+', 'Os últimos três pares; o visor mostra quantos pares já entraram.', '7,00'),
];

export const CATALOGO_AJUDA: readonly ItemAjuda[] = [
  // ───────── Financiamento e prestações
  item('fin-prestacao', FIN, 'Prestação mensal de um financiamento', 'Descobrir o valor da parcela de um empréstimo com prazo e taxa conhecidos.',
    ['pmt', 'parcela', 'financiamento', 'emprestimo', 'hipoteca', 'imovel', 'tvm', 'juros compostos'],
    'R$ 43.400 em 29 anos (348 meses) a 14,25% a.a., parcelas ao fim de cada mês.',
    [LIMPA_FIN, s('29 g 12x', 'Anos × 12 = número de meses (n).', '348,00'), s('14.25 g 12div', 'Taxa anual ÷ 12 = taxa mensal (i).', '1,19'),
      s('43400 PV', 'Valor financiado em PV (positivo: dinheiro que entra).'), s('g END PMT', 'Pagamentos no fim do mês e calcula a parcela.')],
    '-523,99', -523.99, 'Parcela mensal (negativa: dinheiro que sai).', 'Ideia baseada no exemplo da p. 47 do guia HP 12C.'),
  item('fin-prazo', FIN, 'Quantos pagamentos para quitar o financiamento', 'Descobrir o prazo (n) com valor, taxa e parcela conhecidos.',
    ['prazo', 'numero de parcelas', 'n', 'quitar', 'financiamento', 'emprestimo', 'tvm'],
    'R$ 35.000 a 10,5% a.a., parcelas de R$ 325 ao fim de cada mês.',
    [LIMPA_FIN, s('10.5 g 12div', 'Taxa mensal em i.', '0,88'), s('35000 PV', 'Valor financiado.'), s('325 CHS PMT', 'Parcela com sinal negativo (CHS).'), s('g END n', 'Fim do mês e calcula n (arredondado para cima).')],
    '328,00', 328, 'Número de pagamentos mensais (≈ 27 anos e 4 meses).', 'Ideia baseada no exemplo da p. 41 do guia HP 12C.'),
  item('fin-preco-maximo', FIN, 'Preço máximo de compra com entrada e parcela fixa', 'Quanto posso pagar por um bem, dada a parcela que cabe no bolso e uma entrada.',
    ['valor do financiamento', 'valor presente', 'pv', 'entrada', 'carro', 'veiculo', 'parcela'],
    'Parcelas de R$ 150 por 4 anos a 15% a.a. (capitalização mensal) e entrada de R$ 1.500.',
    [LIMPA_FIN, s('4 g 12x', '48 meses.', '48,00'), s('15 g 12div', 'Taxa mensal de 1,25%.', '1,25'), s('150 CHS PMT g END', 'Parcela de R$ 150 ao fim de cada mês.'),
      s('PV', 'Calcula o valor que o banco financia.', '5.389,72'), s('1500 +', 'Soma a entrada ao valor financiado.')],
    '6.889,72', 6889.72, 'Preço máximo do bem (financiado + entrada).', 'Ideia baseada no exemplo da p. 45 do guia HP 12C.'),
  item('fin-saldo-devedor', FIN, 'Saldo devedor depois de alguns anos', 'Quanto ainda falta pagar (saldo devedor, pagamento final) após um número de parcelas.',
    ['saldo', 'saldo devedor', 'balao', 'quitacao', 'fv', 'financiamento', 'hipoteca'],
    'Financiamento de R$ 43.400, 14,25% a.a., parcela de R$ 523,99; saldo após 5 anos (60 parcelas).',
    [LIMPA_FIN, s('5 g 12x 14.25 g 12div', '60 meses e taxa mensal.'), s('43400 PV 523.99 CHS PMT g END', 'Valor financiado, parcela e pagamento no fim do mês.'), s('FV', 'Calcula o valor futuro: o saldo devedor (negativo = ainda se deve).')],
    '-42.652,37', -42652.37, 'Saldo devedor após 60 parcelas.', 'Ideia baseada no exemplo da p. 49 do guia HP 12C.'),
  item('fin-pagamento-adiantado', FIN, 'Parcela com pagamento no início do período (adiantado)', 'Aluguel, leasing ou financiamento em que a 1ª parcela é paga na contratação.',
    ['beg', 'inicio do periodo', 'antecipada', 'adiantado', 'aluguel', 'leasing', 'arrendamento', 'pmt', 'prestacao'],
    'Equipamento de R$ 750 em 12 meses, 15% a.a., parcelas no início de cada mês.',
    [s('g BEG f CLEAR_FIN f FIX2', 'Modo BEG (início do período), limpa o financeiro e fixa 2 casas.'), s('12 n', 'Prazo: 12 meses.'), s('15 g 12div', 'Taxa mensal.', '1,25'),
      s('750 CHS PV', 'Valor do bem (negativo).'), s('PMT', 'Calcula a parcela adiantada.')],
    '66,86', 66.86, 'Parcela mensal paga no início do mês.', 'Ideia baseada no exemplo da p. 157 do guia HP 12C.'),
  item('fin-bem-desvaloriza', POU, 'Valor de um bem que se desvaloriza', 'Valor futuro com taxa negativa (depreciação anual por percentual).',
    ['desvalorizacao', 'taxa negativa', 'valor futuro', 'fv', 'imovel'],
    'Imóvel de R$ 32.000 que perde 2% ao ano; valor em 6 anos.',
    [LIMPA_FIN, s('6 n', 'Seis anos.', '6,00'), s('2 CHS i', 'Taxa negativa: −2% a.a.', '-2,00'), s('32000 CHS PV', 'Valor atual (negativo).'), s('FV', 'Calcula o valor futuro.')],
    '28.346,96', 28346.96, 'Valor do bem após 6 anos.', 'Ideia baseada no exemplo da p. 50 do guia HP 12C.'),

  // ───────── Juros compostos e poupança
  item('pou-deposito-inicial', POU, 'Quanto depositar hoje para retirar todo mês', 'Valor inicial (PV) para sacar uma quantia mensal por um período.',
    ['valor presente', 'pv', 'aposentadoria', 'renda mensal', 'resgate', 'beg', 'tvm'],
    'Resgatar R$ 500 no início de cada mês durante 48 meses, a 6% a.a. (capitalização mensal).',
    [LIMPA_REG, s('4 g 12x', '48 meses.', '48,00'), s('6 g 12div', 'Taxa mensal de 0,5%.', '0,50'), s('500 PMT', 'Retirada mensal.'), s('g BEG', 'Retiradas no início do mês.'), s('PV', 'Calcula o depósito necessário (negativo: dinheiro que você entrega).')],
    '-21.396,61', -21396.61, 'Depósito inicial necessário.', 'Ideia baseada no exemplo da p. 12 do guia HP 12C.'),
  item('pou-deposito-mensal', POU, 'Quanto poupar por mês para atingir uma meta', 'Parcela de poupança (PMT) para chegar a um valor futuro.',
    ['meta', 'investimento', 'poupanca', 'pmt', 'valor futuro', 'fv', 'depositos mensais'],
    'Juntar R$ 10.925,76 em 14 anos a 6% a.a., depósitos ao fim de cada mês.',
    [LIMPA_FIN, s('14 g 12x', '168 meses.', '168,00'), s('6 g 12div', 'Taxa mensal de 0,5%.', '0,50'), s('10925.76 FV', 'Meta em valor futuro.'), s('g END PMT', 'Depósitos no fim do mês: calcula o valor mensal.')],
    '-41,65', -41.65, 'Depósito mensal necessário.', 'Ideia baseada no exemplo da p. 13 do guia HP 12C.'),
  item('pou-taxa', POU, 'Qual a taxa de uma poupança', 'Descobrir a taxa (i) conhecendo prazo, depósitos e meta.',
    ['rentabilidade', 'rendimento', 'taxa de juros', 'i', 'retorno', 'poupanca'],
    'Depósitos de R$ 45 por mês durante 14 anos para chegar a R$ 10.925,76; qual a taxa anual?',
    [LIMPA_FIN, s('14 g 12x', '168 meses.'), s('10925.76 FV', 'Meta.'), s('45 CHS PMT g END', 'Depósito mensal, no fim do mês.'), s('i', 'Calcula a taxa mensal.', '0,42'), s('12 *', 'Multiplica por 12: taxa anual.')],
    '5,01', 5.01, 'Taxa nominal anual (% a.a.).', 'Ideia baseada no exemplo da p. 13 do guia HP 12C.'),
  item('pou-deposito-inicio-mes', POU, 'Saldo de depósitos mensais feitos no início do mês', 'Valor futuro de uma sequência de depósitos adiantados.',
    ['valor futuro', 'fv', 'beg', 'saldo', 'acumulado', 'poupanca', 'depositos'],
    'R$ 50 no início de cada mês, 6,25% a.a., por 2 anos.',
    [LIMPA_FIN, s('2 g 12x 6.25 g 12div', '24 meses e taxa mensal.', '0,52'), s('50 CHS PMT g BEG', 'Depósito mensal no início do mês.'), s('FV', 'Calcula o saldo final.')],
    '1.281,34', 1281.34, 'Saldo ao fim de 2 anos.', 'Ideia baseada no exemplo da p. 50 do guia HP 12C.'),
  item('pou-prazo-meta', POU, 'Quanto tempo leva para chegar a uma meta', 'Prazo (n) para juntar um valor com depósitos periódicos e um saldo inicial.',
    ['tempo', 'prazo', 'n', 'meta', 'poupanca', 'capitalizacao quinzenal'],
    'Saldo inicial de R$ 775, depósitos quinzenais de R$ 50, 6,25% a.a. (taxa quinzenal = anual ÷ 24); meta de R$ 4.000.',
    [LIMPA_FIN, s('6.25 ENTER 24 / i', 'Taxa por quinzena (6,25 ÷ 24) guardada em i.', '0,26'), s('775 CHS PV 50 CHS PMT', 'Saldo inicial e depósito (negativos).'), s('4000 FV g END n', 'Meta e cálculo do número de quinzenas.', '58,00'), s('2 /', 'Duas quinzenas por mês: converte para meses.')],
    '29,00', 29, 'Número de meses.', 'Ideia baseada no exemplo da p. 43 do guia HP 12C.'),

  // ───────── Fluxo de caixa
  item('flx-vpl', FLX, 'VPL (valor presente líquido) de um investimento', 'Avaliar se um projeto com fluxos de caixa diferentes vale a pena a uma taxa de retorno.',
    ['npv', 'vpl', 'valor presente liquido', 'projeto', 'investimento', 'fluxos', 'cf0', 'cfj'],
    'Investimento de R$ 80.000; fluxos: −500, 4.500, 5.500, 4.500 e 130.000; retorno exigido de 13%.',
    [LIMPA_REG, s('80000 CHS g CF0', 'Fluxo inicial (CF₀) negativo.', '-80.000,00'), s('500 CHS g CFj 4500 g CFj 5500 g CFj 4500 g CFj 130000 g CFj', 'Cada fluxo seguinte com g CFⱼ.', '130.000,00'),
      s('13 i', 'Taxa de retorno por período.', '13,00'), s('f NPV', 'Calcula o VPL.')],
    '212,18', 212.18, 'VPL positivo: o projeto supera 13% ao ano.', 'Ideia baseada no exemplo da p. 62 do guia HP 12C.'),
  item('flx-vpl-repetidos', FLX, 'VPL com fluxos repetidos (Nj)', 'Usar g Nⱼ quando o mesmo valor se repete em vários períodos seguidos.',
    ['npv', 'vpl', 'nj', 'fluxos iguais', 'fluxos repetidos', 'terreno'],
    'Terreno de R$ 79.000 com fluxos de 14.000; 11.000; 10.000 (3×); 9.100; 9.000 (2×); 4.500 e 100.000; retorno de 13,5%.',
    [LIMPA_REG, s('79000 CHS g CF0', 'Investimento inicial.'), s('14000 g CFj 11000 g CFj 10000 g CFj 3 g Nj', 'O fluxo de 10.000 repete 3 vezes (g Nⱼ).', '3,00'),
      s('9100 g CFj 9000 g CFj 2 g Nj 4500 g CFj 100000 g CFj', 'Demais fluxos; 9.000 repete 2 vezes.'), s('13.5 i f NPV', 'Taxa e VPL.')],
    '907,77', 907.77, 'VPL do terreno a 13,5%.', 'Ideia baseada no exemplo da p. 64 do guia HP 12C.'),
  item('flx-tir', FLX, 'TIR (taxa interna de retorno)', 'Descobrir a taxa que torna o VPL do projeto igual a zero.',
    ['irr', 'tir', 'taxa interna de retorno', 'retorno do projeto', 'investimento', 'fluxos', 'rentabilidade'],
    'Terreno de R$ 79.000 com os fluxos do exemplo anterior (14.000; 11.000; 10.000 ×3; 9.100; 9.000 ×2; 4.500; 100.000).',
    [LIMPA_REG, s('79000 CHS g CF0', 'Investimento inicial.'), s('14000 g CFj 11000 g CFj 10000 g CFj 3 g Nj 9100 g CFj 9000 g CFj 2 g Nj 4500 g CFj 100000 g CFj', 'Todos os fluxos.'), s('f IRR', 'Calcula a TIR (pode demorar um instante).')],
    '13,72', 13.72, 'TIR de 13,72% por período.', 'Ideia baseada no exemplo da p. 65 do guia HP 12C.'),
  item('flx-vp-futuro', FLX, 'Valor de hoje de rendas que só começam no futuro', 'Valor presente de uma série de recebimentos adiada, usando zeros com Nⱼ.',
    ['valor presente', 'vpl', 'npv', 'heranca', 'renda adiada', 'carencia', 'nj'],
    'R$ 7.000 por ano durante 4 anos, começando daqui a 9 anos, com fundo a 6% a.a.',
    [LIMPA_REG, s('0 g CF0 0 g CFj 8 g Nj', 'Fluxo inicial zero e 8 períodos sem recebimento.'), s('7000 g CFj 4 g Nj', 'Quatro recebimentos de R$ 7.000.'), s('6 i f NPV', 'Taxa de 6% e VPL: quanto aplicar hoje.')],
    '15.218,35', 15218.35, 'Valor necessário hoje.', 'Ideia baseada no exemplo da p. 138 do guia HP 12C.'),

  // ───────── Amortização
  item('amo-primeiro-ano', AMO, 'Juros e amortização do primeiro ano', 'Separar quanto das parcelas de um período foi juros, quanto abateu a dívida e o saldo.',
    ['amort', 'amortizacao', 'juros pagos', 'principal', 'saldo devedor', 'tabela price', 'financiamento'],
    'Hipoteca de R$ 50.000, 13,25% a.a., parcela de R$ 573,35; veja o 1º ano (12 parcelas).',
    [LIMPA_FIN, s('13.25 g 12div 50000 PV 573.35 CHS PMT g END', 'Taxa mensal, valor, parcela e fim do mês.'), s('12 f AMORT', 'Amortiza 12 parcelas: o visor mostra os juros pagos.', '-6.608,89'),
      s('x<>y', 'Troca: aparece o principal amortizado.', '-271,31'), s('RCL PV', 'O saldo devedor restante fica em PV.')],
    '49.728,69', 49728.69, 'Saldo devedor após o 1º ano.', 'Ideia baseada no exemplo da p. 55 do guia HP 12C.'),
  item('amo-primeira-parcela', AMO, 'Parte de juros e de principal da 1ª parcela', 'Quanto da primeira parcela é juro e quanto abate a dívida.',
    ['amort', 'amortizacao', 'juros da parcela', 'principal', 'prestacao', 'pmt', 'financiamento'],
    'Hipoteca de R$ 50.000, 13,25% a.a., 30 anos; 1ª parcela.',
    [LIMPA_FIN, s('13.25 g 12div g END 30 g 12x 50000 PV PMT', 'Calcula a parcela (R$ 562,89).', '-562,89'), s('0 n', 'Zera n: a amortização conta a partir daqui.', '0,00'),
      s('1 f AMORT', 'Amortiza 1 parcela: o visor mostra o juro dela.', '-552,08'), s('x<>y', 'Troca: aparece o principal (a parte que abate a dívida).')],
    '-10,81', -10.81, 'Principal da 1ª parcela (o restante é juro).', 'Ideia baseada no exemplo da p. 57 do guia HP 12C.'),

  // ───────── Depreciação
  item('dep-saldo-decrescente', DEP, 'Depreciação por saldos decrescentes (DB)', 'Depreciação acelerada de uma máquina ano a ano.',
    ['db', 'saldos decrescentes', 'saldo decrescente', 'depreciacao acelerada', 'maquina', 'residual'],
    'Máquina de R$ 10.000, valor de revenda R$ 500, vida de 5 anos, fator 200%. Veja os 3 primeiros anos.',
    [LIMPA_REG, s('10000 PV 500 FV 5 n 200 i', 'Custo (PV), revenda (FV), vida útil (n) e fator em % (i).'), s('1 f DB', 'Depreciação do 1º ano.', '4.000,00'), s('x<>y', 'Valor ainda depreciável após o 1º ano.', '5.500,00'),
      s('2 f DB x<>y', '2º ano: depreciação 2.400,00 e restante 3.100,00.', '3.100,00'), s('3 f DB x<>y', '3º ano: depreciação 1.440,00; troca para ver o restante.')],
    '1.660,00', 1660, 'Valor restante depois do 3º ano.', 'Ideia baseada no exemplo da p. 71 do guia HP 12C.'),
  item('dep-linear', DEP, 'Depreciação linear (SL)', 'Depreciação em parcelas iguais ao longo da vida útil.',
    ['sl', 'linha reta', 'depreciacao linear', 'quotas iguais', 'bem', 'equipamento'],
    'Equipamento de R$ 10.000, revenda de R$ 500, 5 anos de vida: (10.000 − 500) ÷ 5 por ano.',
    [LIMPA_REG, s('10000 PV 500 FV 5 n', 'Custo, valor de revenda e vida útil.'), s('1 f SL', 'Depreciação do 1º ano (SL calcula a parcela fixa).')],
    '1.900,00', 1900, 'Depreciação anual fixa.', 'Conferido à mão: (10.000 − 500) ÷ 5 = 1.900. Função SL do guia HP 12C.'),
  item('dep-soma-digitos', DEP, 'Depreciação pela soma dos dígitos dos anos (SOYD)', 'Depreciação acelerada em quotas decrescentes.',
    ['soyd', 'soma dos digitos', 'depreciacao acelerada', 'bem', 'equipamento'],
    'Equipamento de R$ 10.000, revenda de R$ 500, 5 anos: 1º ano = 9.500 × 5 ÷ 15.',
    [LIMPA_REG, s('10000 PV 500 FV 5 n', 'Custo, valor de revenda e vida útil.'), s('1 f SOYD', 'Depreciação do 1º ano.')],
    '3.166,67', 3166.67, 'Depreciação do 1º ano.', 'Conferido à mão: 9.500 × 5 ÷ (5+4+3+2+1) = 3.166,67. Função SOYD do guia HP 12C.'),

  // ───────── Calendário
  item('cal-vencimento', CAL, 'Data daqui a N dias', 'Calcular a data de vencimento somando dias a uma data (e o dia da semana).',
    ['data', 'vencimento', 'prazo em dias', 'somar dias', 'date', 'dia da semana', 'calendario'],
    'Opção comprada em 14/05/2004, válida por 120 dias.',
    [FIX, s('g D.MY', 'Formato dia-mês-ano.'), s('14.052004 ENTER', 'Data como DD.MMAAAA e ENTER.', '14,05'), s('120 g DATE', 'Soma 120 dias: aparece a data e o dia da semana (6 = sábado).')],
    '11-09-2004 6', 11.092004, 'Vencimento em 11/09/2004 (sábado).', 'Ideia baseada no exemplo da p. 31 do guia HP 12C.'),
  item('cal-dias-entre-datas', CAL, 'Dias entre duas datas', 'Número de dias corridos e de dias no ano comercial (30/360) entre duas datas.',
    ['quantos dias', 'ddys', 'diferenca de datas', 'intervalo', 'prazo', 'calendario', 'datas'],
    'De 03/06/2004 a 14/10/2005.',
    [FIX, s('g D.MY', 'Formato dia-mês-ano.'), s('3.062004 ENTER', 'Data inicial.', '3,06'), s('14.102005 g DDYS', 'Data final e ΔDYS: dias exatos.', '498,00'), s('x<>y', 'Troca: dias no ano comercial de 360 dias.')],
    '491,00', 491, 'Dias na base 30/360 (498 são os dias corridos).', 'Ideia baseada no exemplo da p. 31 do guia HP 12C.'),

  // ───────── Estatística
  item('est-media', EST, 'Média de uma lista de números', 'Média de duas variáveis (x e y) com Σ+.',
    ['media', 'media aritmetica', 'x barra', 'mean', 'estatistica', 'sigma'],
    'Sete vendedores: horas por semana (Y) e vendas mensais (X). Média das vendas.',
    [LIMPA_SIG, ...ESTAT_DADOS, s('g MEAN', 'Média de X (vendas).')],
    '21.714,29', 21714.29, 'Média de X. Com x<>y, a média de Y (horas) é 40,00.', 'Ideia baseada no exemplo da p. 82 do guia HP 12C.'),
  item('est-desvio-padrao', EST, 'Desvio padrão amostral', 'Dispersão dos dados em torno da média.',
    ['desvio padrao', 'desvio', 'stdev', 'dispersao', 'variabilidade', 'estatistica'],
    'Mesmos sete vendedores do item de média.',
    [LIMPA_SIG, ...ESTAT_DADOS, s('g STDEV', 'Desvio padrão amostral de X (vendas).')],
    '4.820,59', 4820.59, 'Desvio padrão das vendas (x<>y mostra 6,03 para as horas).', 'Ideia baseada no exemplo da p. 83 do guia HP 12C.'),
  item('est-media-ponderada', EST, 'Média ponderada', 'Média em que cada valor tem um peso (litros, quantidades…).',
    ['media ponderada', 'peso', 'custo medio', 'xw', 'estatistica'],
    'Quatro postos: R$ 1,16 (15 L), R$ 1,24 (7 L), R$ 1,20 (10 L) e R$ 1,18 (17 L).',
    [LIMPA_SIG, s('1.16 ENTER 15 SIGMA+', 'Preço, ENTER, peso e Σ+.', '1,00'), s('1.24 ENTER 7 SIGMA+ 1.20 ENTER 10 SIGMA+ 1.18 ENTER 17 SIGMA+', 'Demais postos.', '4,00'), s('g XW', 'Média ponderada.')],
    '1,19', 1.19, 'Custo médio por litro.', 'Ideia baseada no exemplo da p. 85 do guia HP 12C.'),
  item('est-regressao', EST, 'Estimativa por regressão linear', 'Prever X para um valor dado de Y a partir da reta ajustada aos pares.',
    ['regressao', 'previsao', 'estimativa', 'correlacao', 'xhat', 'tendencia', 'estatistica'],
    'Com os dados dos sete vendedores, estimar as vendas para 48 horas por semana.',
    [LIMPA_SIG, ...ESTAT_DADOS, s('48 g XHAT_R', 'Digita 48 (valor de Y) e pede x̂,r: vendas estimadas.')],
    '28.818,93', 28818.93, 'Vendas estimadas para 48 h/semana.', 'Ideia baseada no exemplo da p. 84 do guia HP 12C.'),

  // ───────── Percentuais e desconto
  item('pct-percentual', PCT, 'Percentual de um valor', 'Calcular quanto é X% de um número.',
    ['porcentagem', 'percentagem', 'por cento', '%', 'percentual'],
    '14% de R$ 300.',
    [FIX, s('300 ENTER 14 %', 'Valor, ENTER, percentual e a tecla %.')],
    '42,00', 42, 'Valor do percentual.', 'Ideia baseada no exemplo da p. 26 do guia HP 12C.'),
  item('pct-desconto-imposto', PCT, 'Preço com desconto e depois imposto', 'Aplicar um desconto e sobre o resultado acrescentar um imposto.',
    ['desconto', 'abatimento', 'acrescimo', 'imposto', 'preco final', 'percentual'],
    'Carro de R$ 13.250 com 8% de desconto e 6% de imposto sobre o valor com desconto.',
    [FIX, s('13250 ENTER 8 %', 'Calcula o desconto de 8%.', '1.060,00'), s('-', 'Subtrai: preço com desconto.', '12.190,00'), s('6 %', 'Imposto de 6% sobre o valor com desconto.', '731,40'), s('+', 'Soma o imposto.')],
    '12.921,40', 12921.4, 'Custo total.', 'Ideia baseada no exemplo da p. 27 do guia HP 12C.'),
  item('pct-variacao', PCT, 'Variação percentual entre dois valores', 'Quanto um valor subiu ou caiu em % (Δ%).',
    ['variacao', 'delta percentual', 'queda', 'alta', 'crescimento', 'inflacao', 'delta'],
    'Ação que foi de 58,50 para 53,25.',
    [FIX, s('58.5 ENTER 53.25', 'Valor antigo, ENTER, valor novo.'), s('DELTA%', 'A tecla Δ% calcula a variação.')],
    '-8,97', -8.97, 'Queda de 8,97%.', 'Ideia baseada no exemplo da p. 27 do guia HP 12C.'),
  item('pct-do-total', PCT, 'Quanto uma parte representa do total', 'Participação percentual (%T) de uma parte no total.',
    ['participacao', 'percentual do total', 'porcentagem do total', 'proporcao', 'mix'],
    'Vendas em milhões: EUA 3,92; Europa 2,36; resto 1,67. Qual % é a Europa?',
    [FIX, s('3.92 ENTER 2.36 + 1.67 +', 'Soma as três regiões: total 7,95.', '7,95'), s('2.36 %T', 'Digita a parte (Europa) e pede %T.')],
    '29,69', 29.69, 'Europa = 29,69% do total.', 'Ideia baseada no exemplo da p. 28 do guia HP 12C.'),

  // ───────── Taxas
  item('tax-nominal-efetiva', TAX, 'Converter taxa nominal em efetiva', 'Taxa efetiva anual a partir de uma taxa nominal capitalizada em partes do ano.',
    ['conversao de taxa', 'taxa efetiva', 'taxa equivalente', 'taxa nominal', 'capitalizacao', 'juros compostos'],
    'Taxa nominal de 5,25% a.a. capitalizada trimestralmente.',
    [s('g END f CLEAR_FIN f FIX2', 'Fim do período, limpa o financeiro e fixa 2 casas.'), s('5.25 ENTER 4 n / i', 'Taxa trimestral = 5,25 ÷ 4 em i; n = 4.', '1,31'), s('100 CHS ENTER PV FV +', 'Aplica 100 por 4 trimestres e soma o PV: o ganho em %.')],
    '5,35', 5.35, 'Taxa efetiva anual.', 'Ideia baseada no exemplo da p. 163 do guia HP 12C.'),
  item('tax-efetiva-nominal', TAX, 'Converter taxa efetiva em nominal', 'Taxa nominal anual a partir da taxa efetiva anual.',
    ['conversao de taxa', 'taxa nominal', 'taxa efetiva', 'taxa equivalente', 'capitalizacao', 'juros compostos'],
    'Taxa efetiva de 5,35% a.a. capitalizada trimestralmente.',
    [LIMPA_FIN, s('4 n 100 ENTER PV 5.35 + CHS FV', 'Capital 100 que vira 105,35 em um ano (4 trimestres).', '-105,35'), s('i', 'Taxa trimestral.', '1,31'), s('RCL n *', 'Multiplica por 4 (n): taxa nominal anual.')],
    '5,25', 5.25, 'Taxa nominal anual.', 'Ideia baseada no exemplo da p. 164 do guia HP 12C.'),
  item('tax-capitalizacao-semestral', TAX, 'Valor futuro com capitalização semestral', 'Usar anos × 2 e taxa ÷ 2 quando os juros são creditados por semestre.',
    ['conversao de taxa', 'capitalizacao semestral', 'taxa equivalente', 'valor futuro', 'apolice', 'fv', 'juros compostos'],
    'R$ 5.000 a 5,35% a.a., capitalização semestral, por 14 anos.',
    [LIMPA_FIN, s('14 ENTER 2 * n', 'Anos × 2 = 28 semestres.', '28,00'), s('5.35 ENTER 2 / i', 'Taxa anual ÷ 2 = taxa por semestre.', '2,68'), s('5000 CHS PV FV', 'Aplica R$ 5.000 e calcula o valor futuro.')],
    '10.470,85', 10470.85, 'Valor após 14 anos.', 'Ideia baseada no exemplo da p. 12 do guia HP 12C.'),

  // ───────── Operações e pilha
  item('ops-encadeado', OPS, 'Cálculo com parênteses usando a pilha', 'Resolver (3 + 4) × (5 + 6) sem parênteses, guardando resultados na pilha RPN.',
    ['rpn', 'pilha', 'parenteses', 'enter', 'expressao', 'calculo encadeado'],
    '(3 + 4) × (5 + 6).',
    [FIX, s('3 ENTER 4 +', 'Primeiro parêntese: 7 fica na pilha.', '7,00'), s('5 ENTER 6 +', 'Segundo parêntese: 11; o 7 sobe para Y.', '11,00'), s('*', 'Multiplica Y × X.')],
    '77,00', 77, 'Resultado da expressão.', 'Ideia baseada nos exercícios da p. 22 do guia HP 12C.'),
  item('ops-trocar-xy', OPS, 'Trocar a ordem dos números (x⇄y)', 'Corrigir a ordem de digitação antes de subtrair ou dividir.',
    ['trocar', 'x<>y', 'inverter ordem', 'pilha', 'rpn', 'subtracao'],
    'Digitou 25,83 ENTER 144,25 mas queria 144,25 − 25,83.',
    [FIX, s('25.83 ENTER 144.25', 'Os dois números: X = 144,25.', '144,25'), s('x<>y', 'Troca X e Y.', '25,83'), s('-', 'Agora Y − X = 144,25 − 25,83.')],
    '118,42', 118.42, 'Y − X após a troca (144,25 − 25,83).', 'Ideia baseada no exemplo da p. 77 do guia HP 12C.'),
  item('ops-potencia', OPS, 'Potência e raiz (yˣ)', 'Elevar um número a qualquer expoente, inclusive fracionário.',
    ['potencia', 'expoente', 'raiz', 'raiz cubica', 'y elevado a x', 'yx'],
    'Raiz cúbica de 2: 2^(1/3).',
    [FIX, s('2 ENTER 3 1/x', 'Base 2 e expoente 1/3.'), s('yx', 'Calcula a potência.')],
    '1,26', 1.26, 'Raiz cúbica de 2.', 'Ideia baseada no exemplo da p. 88 do guia HP 12C.'),
  item('ops-logaritmo-10', OPS, 'Logaritmo na base 10 com LN', 'A 12C só tem logaritmo natural; log₁₀ x = ln x ÷ ln 10.',
    ['logaritmo', 'log', 'ln', 'log10', 'mudanca de base'],
    'log₁₀ de 100.',
    [FIX, s('100 g LN', 'ln 100.', '4,61'), s('10 g LN', 'ln 10 (o 4,61 sobe para Y).', '2,30'), s('/', 'ln 100 ÷ ln 10.')],
    '2,00', 2, 'log₁₀ 100 = 2.', 'Ideia baseada no exemplo da p. 86 do guia HP 12C.'),
];
