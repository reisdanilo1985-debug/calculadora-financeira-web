/**
 * Falhas CONFIRMADAS do motor contra o manual (Estágio 2). Cada id roda como `it.fails`: a suíte fica verde
 * enquanto a falha existir e fica VERMELHA quando alguém corrigir (aí remover daqui). Detalhe em
 * /workspace/calc-fin/auditoria-12c/falhas.md (gerado por gerar-falhas.test.ts).
 * Atribuição de causa conferida em experimento descartável: aplicar G1 sozinho zera os 15 casos G1.
 */
export interface FalhaConhecida { grupo: string; hipotese: string }

const G1 = { grupo: 'G1 · marca de tecla financeira e fim de digitação', hipotese: 'g BEG / g END / g D.MY / g M.DY zeram a marca `ultimaFin` (calculadora.ts, tecla()) e não encerram a digitação em curso (executar() não chama finalizar()). Manual p. 12, 41, 43: a tecla financeira seguinte CALCULA depois de g BEG/g END; p. 31: g D.MY encerra a entrada' };
const G1c = { grupo: 'G1 (cascata)', hipotese: 'Consequência de G1 num caso anterior da mesma sequência (estado herdado do exemplo anterior)' };
const G2 = { grupo: 'G2 · registradores de fluxo (CF0/CFj)', hipotese: 'CF0/CFj guardam os fluxos numa lista interna: não atualizam o registrador n (contagem de CFj, `RCL n`), não gravam em R0..Rn (STO 2 não altera CF2) e NPV não grava o resultado no registrador PV (manual p. 59, 62, 64, 68, 153)' };
const G2b = { grupo: 'G2 · n como contador de fluxos', hipotese: 'NPV/IRR ignoram o registrador n: o manual (p. 188) dá Error 6 para n > 20, n não inteiro ou n < 0; o motor responde Error 3 (sem CF0) porque n não é a contagem de fluxos' };

export const FALHAS_CONHECIDAS: Record<string, FalhaConhecida> = {
  'S0-p12-01': G1, 'S0-p12-02': G1c, 'S0-p13-01': G1c,
  'S2-p31-01': G1, 'S2-p31-02': G1c,
  'S3-p41-01': G1, 'S3-p42-01': G1, 'S3-p43-01': G1, 'S3-p44-01': G1, 'S3-p45-02': G1, 'S3-p46-01': G1,
  'S3-p47-01': G1, 'S3-p48-01': G1, 'S3-p49-01': G1, 'S3-p50-01': G1,
  'S4-p62-01': G2, 'S4-p64-01': G2, 'S4-p65-01': G2, 'S4-p68-01': G2, 'S4-p69-01': G2, 'S13-p153-01': G2,
  'S5-p75-01': { grupo: 'G3 · FIX 9', hipotese: 'formatarFix exibe 9 casas; a 12C exibe no máximo 8 (p. 75: "somente oito são exibidas")' },
  'S6-p85-01': { grupo: 'G5 · funções de dois resultados', hipotese: 'dupla() sobrescreve Y em vez de levantar a pilha (Apêndice A p. 180: ŷ,r deixa o resultado anterior em Z). Além disso o manual imprime 0,001 com FIX 2 (erro de impressão: o visor mostraria 0,00) — mesmo com o motor corrigido este esperado literal não é atingível' },
  'S6-p85-02': { grupo: 'G4 · média ponderada', hipotese: 'mediaPonderada() = Σxy/Σy; a 12C calcula x̄w = Σxy/Σx (peso em X, valor em Y; p. 85–86). Obtido 12,16 = 58,14/4,78' },
  'APC-p186-18': { grupo: 'G6 · códigos de erro', hipotese: 'g 12× estoura → motor dá Error 0 (validar() com código 0); o Apêndice C (p. 186) lista 12× em Error 1' },
  'APC-p187-13': { grupo: 'G6 · STO aritmética R5–R9', hipotese: 'armazenar() aceita aritmética em qualquer R0–R9/R.0–R.9; manual p. 187: R5–R9 e R.0–R.9 → Error 4 (motor nem tem Error 4)' },
  'APC-p187-14': { grupo: 'G6 · STO aritmética R5–R9', hipotese: 'idem APC-p187-13 (STO −)' },
  'APC-p187-15': { grupo: 'G6 · STO aritmética R5–R9', hipotese: 'idem APC-p187-13 (STO ×)' },
  'APC-p187-16': { grupo: 'G6 · STO aritmética R5–R9', hipotese: 'idem APC-p187-13 (STO ÷)' },
  'APC-p187-17': { grupo: 'G6 · STO aritmética R5–R9', hipotese: 'idem APC-p187-13 (R.0)' },
  'APC-p187-18': { grupo: 'G6 · STO aritmética R5–R9', hipotese: 'idem APC-p187-13 (R.9)' },
  'APC-p188-02': { grupo: 'G6 · gabarito duvidoso', hipotese: 'o Apêndice C (p. 188, imagem conferida) lista PMT: "n = 0 / i = 0 / i ≤ 100" — o "i = 0" e o "i ≤ 100" parecem erros de impressão (provável "i ≤ −100"). O motor calcula PMT linear com i = 0 (−83,33). Não é afirmável como defeito do motor sem o aparelho' },
  'APC-p188-04': { grupo: 'G6 · códigos de erro', hipotese: 'AMORT aceita x = 0; manual p. 188: x ≤ 0 ou x não inteiro → Error 5 (amortizar() só rejeita x<0)' },
  'APC-p188-07': { grupo: 'G6 · códigos de erro', hipotese: 'SL com n = 0 dá Error 0 (divisão por zero); manual p. 188: n ≤ 0 → Error 5' },
  'APC-p188-08': { grupo: 'G6 · códigos de erro', hipotese: 'SOYD não valida n > 10^10; manual p. 188 → Error 5' },
  'APC-p188-09': { grupo: 'G6 · códigos de erro', hipotese: 'DB com x = 0 dá Error 0; manual p. 188: x ≤ 0 → Error 5' },
  'APC-p188-10': { grupo: 'G6 · códigos de erro', hipotese: 'DB com x não inteiro dá Error 0; manual p. 188: Error 5' },
  'APC-p188-11': G2b, 'APC-p188-12': G2b, 'APC-p188-13': G2b,
  'APC-p188-15': { grupo: 'G6 · códigos de erro', hipotese: 'Nj com x < 0 dá Error 3; manual p. 188: Error 6' },
  'APC-p188-16': { grupo: 'G6 · códigos de erro', hipotese: 'Nj com x não inteiro dá Error 3; manual p. 188: Error 6' },
};

/** Diferenças só de apresentação (valor confere) — cada classe vira um `it.fails`. */
export const CLASSES_FORMATO: Record<string, { titulo: string; hipotese: string }> = {
  'ponto-final-inteiro': {
    titulo: 'visor mostra o ponto decimal final em inteiros ("13," ao digitar; "15," em FIX 0)',
    hipotese: 'formatarEntrada() e formatarFix(x, 0) omitem a vírgula final; manual p. 17/75 mostra "13," e "15,"',
  },
  'separador-data': {
    titulo: 'datas aparecem como "11-09-2004 6"; o manual mostra "11,09,2004 6"',
    hipotese: 'formatarData() usa "-" como separador; no mostrador de 7 segmentos o manual usa o ponto/vírgula de cada campo (p. 30–31)',
  },
};
