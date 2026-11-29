/** Tipos, tabelas de tokens, pendências e erratas dos casos do manual — SEM fs/DOM/motor (reutilizado pelo E2E). */
export interface Esperado { apos_token_indice: number; visor: string; valor: number | null; nota?: string }
export interface Caso {
  id: string; secao: string; pagina_pdf: number; pagina_impressa: number; funcao: string; descricao: string;
  teclas: string[];
  setup: { fix: number | null; modo: string | null; data: string | null; flagC: boolean | null; registradores: Record<string, string>; pre_requisito: string | null };
  esperados: Esperado[]; observacoes: string; origem: string;
}

/** nome da função (vocabulário do JSON) → tecla física do painel (a função f/g vem DEPOIS do token f/g). */
export const TECLA_F: Record<string, string> = {
  AMORT: 'n', NPV: 'PV', RND: 'PMT', IRR: 'FV', SL: '%T', SOYD: 'Δ%', DB: '%',
  CLEAR_SIGMA: 'SST', CLEAR_FIN: 'x<>y', CLEAR_REG: 'CLx',
};
export const TECLA_G: Record<string, string> = {
  '12x': 'n', '12div': 'i', CF0: 'PV', CFj: 'PMT', Nj: 'FV', DATE: 'CHS', BEG: '7', END: '8',
  DDYS: 'EEX', 'D.MY': '4', 'M.DY': '5', SQRT: 'y^x', EXP: '1/x', LN: '%T', FRAC: 'Δ%', INTG: '%',
  MEAN: '0', STDEV: '.', XHAT_R: '1', YHAT_R: '2', XW: '6', FACT: '3', LSTx: 'ENTER',
};
export const TECLA_PRIMARIA: Record<string, string> = { yx: 'y^x', DELTA: 'Δ%', 'DELTA%': 'Δ%', RDOWN: 'R↓' };

/** Funções que o motor ainda não tem: o caso inteiro vira "pendente". */
const PENDENTES: Record<string, string> = {
  INT: 'INT (juros simples)', PRICE: 'PRICE', YTM: 'YTM', MEM: 'g MEM',
  'P/R': 'programação (P/R)', CLEAR_PRGM: 'CLEAR PRGM', 'R/S': 'programação (R/S)', GTO: 'programação (GTO)',
  SST: 'programação (SST)', BST: 'programação (BST)', PSE: 'programação (PSE)', 'x<=y': 'teste x≤y', 'x=0': 'teste x=0',
  OFF: 'OFF / memória contínua', MINUS_HOLD: 'ON+− (Pr Error)', CLEAR_PREFIX: 'CLEAR PREFIX',
};

export function aplicarErrata(c0: Caso): Caso {
  const er = ERRATA[c0.id];
  return er ? { ...c0, teclas: er.teclas ?? c0.teclas, esperados: c0.esperados.map((e) => ({ ...e, apos_token_indice: er.idxEsperado?.[e.apos_token_indice] ?? e.apos_token_indice })) } : c0;
}

export function motivoPendente(c: Caso): string | null {
  if (c.teclas.length === 0) return `pendente: sem sequência de teclas no manual — condição apenas descritiva (p. ${c.pagina_pdf})`;
  if (c.funcao === 'PROG') return `pendente: programação (p. ${c.pagina_pdf})`;
  const t = c.teclas;
  for (let k = 0; k < t.length; k++) {
    if (PENDENTES[t[k]]) return `pendente: ${PENDENTES[t[k]]} (p. ${c.pagina_pdf})`;
    if (t[k] === '.' && t[k - 1] === 'f') return `pendente: SCI (f .) (p. ${c.pagina_pdf})`;
    // RCL g CFj / RCL g Nj existem desde o Estágio 3; as demais combinações (RCL g 12÷, RCL g R/S) seguem pendentes
    if (t[k] === 'g' && t[k - 1] === 'RCL' && !['CFj', 'Nj'].includes(t[k + 1])) return `pendente: RCL g <tecla> (p. ${c.pagina_pdf})`;
  }
  return null;
}


/**
 * ERRATA — o gabarito (manual) NÃO muda. Aqui ficam só defeitos comprovados da EXTRAÇÃO (casos.json, Estágio 1)
 * ou erros de impressão do manual que impedem o exemplo de ser reproduzido como está. Cada item diz o porquê.
 */
export const ERRATA: Record<string, { teclas?: string[]; idxEsperado?: Record<number, number>; motivo: string }> = {
  'S12-p132-01': {
    teclas: ['g', 'END', 'f', 'CLEAR_FIN', '21', 'g', '12x', '9', 'g', '12div', '100000', 'CHS', 'PV', 'PMT', 'RCL', 'n', '42', '-', 'n', '79000', 'CHS', 'PV', 'i', '12', '*'],
    motivo: 'p. 132: o manual imprime "17 g 12÷", mas o enunciado (9% a.a.) e o visor 0,75 exigem 9 (9/12 = 0,75; 17/12 = 1,42)',
  },
  'APC-p187-09': {
    idxEsperado: { 13: 12 },
    motivo: 'sequência sintetizada pelo extrator: o erro ocorre já em g ŷ,r (idx 12); a tecla seguinte (x<>y) apenas limpa o erro. Os dados têm x constante (o enunciado dizia y constante); ambos dão Error 2 pelo Apêndice C (p. 187)',
  },
  'APC-p187-10': {
    idxEsperado: { 13: 12 },
    motivo: 'mesmo caso de APC-p187-09 para x̂,r: com y constante nΣy²−(Σy)² = 0 e o Error 2 já ocorre em g x̂,r (idx 12); o x<>y seguinte apenas limpa o erro (Apêndice C, p. 187)',
  },
  'APC-p188-08': {
    teclas: ['f', 'CLEAR_FIN', '1', 'EEX', '11', 'n', '1000', 'PV', '100', 'FV', '1', 'f', 'SOYD'],
    idxEsperado: { 10: 12 },
    motivo: 'sequência sintetizada: "10000000001" tem 11 dígitos e a entrada aceita só 10 (como a 12C); n > 10^10 digita-se 1 EEX 11',
  },
};
