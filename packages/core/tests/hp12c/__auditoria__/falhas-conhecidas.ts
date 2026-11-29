/**
 * Falhas CONFIRMADAS do motor contra o manual (Estágio 2). Cada id roda como `it.fails`: a suíte fica verde
 * enquanto a falha existir e fica VERMELHA quando alguém corrigir (aí remover daqui). Detalhe em
 * /workspace/calc-fin/auditoria-12c/falhas.md (gerado por gerar-falhas.test.ts).
 * Atribuição de causa conferida em experimento descartável: aplicar G1 sozinho zera os 15 casos G1.
 */
export interface FalhaConhecida { grupo: string; hipotese: string }
// Os grupos G1 (marca financeira/fim de digitação), G2 (fluxos nos registradores), G3 (FIX 9), G4 (x̄w), G5 (pilha de 2 resultados) e G6 (códigos de erro)
// do Estágio 2 foram corrigidos no Estágio 3 (ver triagem.md); o histórico completo continua em falhas.md.


/**
 * Estágio 3: restam DOIS casos que não podem passar sem "ajustar o gabarito" — ambos são problemas do próprio
 * manual (justificados abaixo e em triagem.md). Os demais 40 casos do Estágio 2 foram corrigidos no motor.
 */
export const FALHAS_CONHECIDAS: Record<string, FalhaConhecida> = {
  'S6-p85-01': { grupo: 'erro de impressão do manual (p. 85)', hipotese: 'o motor já devolve o valor certo (B = 0,00112602…, conferido em correcoes.test.ts); o manual imprime "0,001" com o formato FIX 2 em uso, onde o visor mostraria 0,00 — o literal impresso não é atingível em FIX 2' },
  'APC-p188-02': { grupo: 'gabarito duvidoso (Apêndice C, p. 188)', hipotese: 'a linha de PMT lista "n = 0 / i = 0 / i ≤ 100"; "i = 0" e "i ≤ 100" são incompatíveis com os exemplos do próprio manual (PMT com taxa zero é linear) e parecem erros de impressão (provável "i ≤ −100"). Sem o aparelho não é afirmável como defeito do motor' },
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
