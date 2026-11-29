/**
 * Vocabulário de tokens (f, g, CLEAR_REG, 12x, NPV, …) → teclas físicas do motor.
 * Fonte única: usada pela auditoria do manual, pelo catálogo da ajuda da 12C e pelo "Executar exemplo".
 */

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

export type PrefixoToken = 'f' | 'g' | null;

/** Teclas físicas de UM token, dado o prefixo (f/g) pendente. Números viram dígitos (+ CHS se negativos). */
export function teclasDoToken(tok: string, prefixo: PrefixoToken): string[] {
  if (/^-?\d*\.?\d+$/.test(tok)) {
    const neg = tok.startsWith('-');
    const dig = [...(neg ? tok.slice(1) : tok)];
    return neg ? [...dig, 'CHS'] : dig;
  }
  if (tok === 'f' || tok === 'g') return [tok];
  if (prefixo === 'f') {
    const m = /^FIX(\d)$/.exec(tok);
    return [m ? m[1] : TECLA_F[tok] ?? tok];
  }
  if (prefixo === 'g') return [TECLA_G[tok] ?? tok]; // 'SIGMA-' segue direto: é o código que o painel envia
  return [TECLA_PRIMARIA[tok] ?? tok];
}

export function proximoPrefixo(tok: string): PrefixoToken {
  return tok === 'f' ? 'f' : tok === 'g' ? 'g' : null;
}

/** Sequência completa de teclas físicas de uma lista de tokens. */
export function tokensParaTeclas(tokens: readonly string[]): string[] {
  const out: string[] = [];
  let p: PrefixoToken = null;
  for (const tok of tokens) { out.push(...teclasDoToken(tok, p)); p = proximoPrefixo(tok); }
  return out;
}
