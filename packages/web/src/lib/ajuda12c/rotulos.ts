/** Rótulos amigáveis dos tokens do motor, para a UI da ajuda (ex.: `f CLEAR_REG` → "f REG"). */
const ROTULO_F: Record<string, string> = { CLEAR_REG: 'REG', CLEAR_FIN: 'FIN', CLEAR_SIGMA: 'Σ', AMORT: 'AMORT', NPV: 'NPV', IRR: 'IRR', SL: 'SL', SOYD: 'SOYD', DB: 'DB', RND: 'RND' };
const ROTULO_G: Record<string, string> = {
  '12x': '12×', '12div': '12÷', CF0: 'CF₀', CFj: 'CFⱼ', Nj: 'Nⱼ', DATE: 'DATE', DDYS: 'ΔDYS', 'D.MY': 'D.MY', 'M.DY': 'M.DY',
  MEAN: 'x̄', STDEV: 's', XHAT_R: 'x̂,r', YHAT_R: 'ŷ,r', XW: 'x̄w', LN: 'LN', SQRT: '√x', EXP: 'eˣ', FRAC: 'FRAC', INTG: 'INTG', FACT: 'n!', LSTx: 'LST x', BEG: 'BEG', END: 'END',
};
const ROTULO_PRIM: Record<string, string> = { '*': '×', '/': '÷', yx: 'yˣ', 'x<>y': 'x⇄y', RDOWN: 'R↓', 'DELTA%': 'Δ%', DELTA: 'Δ%', SIGMA: 'Σ+', 'SIGMA+': 'Σ+', '%T': '%T', '1/x': '1/x' };

/** Agrupa prefixo + função e junta dígitos: ['f','CLEAR_REG','2','5'] → ['f REG','2','5'] (números inteiros ficam como um token só). */
export function rotulosDosTokens(tokens: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if ((t === 'f' || t === 'g') && i + 1 < tokens.length) {
      const prox = tokens[i + 1];
      const fix = t === 'f' ? /^FIX(\d)$/.exec(prox) : null;
      const nome = fix ? `FIX ${fix[1]}` : (t === 'f' ? ROTULO_F : ROTULO_G)[prox] ?? prox;
      out.push(`${t} ${nome}`);
      i++;
    } else out.push(ROTULO_PRIM[t] ?? t.replace('.', ','));
  }
  return out;
}
