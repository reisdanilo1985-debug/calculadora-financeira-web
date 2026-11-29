/**
 * Layout 10 colunas × 4 linhas da 12C (paisagem). Cada tecla manda ao motor (`Calculadora12C.tecla`)
 * o `codigo` físico; os prefixos f/g são resolvidos pelo próprio motor. `f`/`g` são só as legendas
 * exibidas (espelham MAPA_F/MAPA_G de core/src/hp12c/calculadora.ts — há teste de consistência).
 * Sem logotipo nem cores da marca: f = âmbar, g = cinza-azulado.
 */
export type TipoTecla = 'num' | 'op' | 'fin' | 'func' | 'enter' | 'f' | 'g';

export interface Tecla {
  id: string;
  /** texto na face da tecla */
  rotulo: string;
  /** código enviado ao motor (sem f/g) */
  codigo: string;
  /** legenda f (acima) e g (abaixo) */
  f?: string;
  g?: string;
  /** código direto enviado quando g está ativo e a tecla não é uma tecla g do motor (ex.: Σ−) */
  codigoG?: string;
  /** nome falado (leitor de tela) */
  aria: string;
  tipo: TipoTecla;
  /** ocupa duas linhas (ENTER) */
  alta?: boolean;
}

const n = (d: string, extra: Partial<Tecla> = {}): Tecla => ({ id: d, rotulo: d, codigo: d, aria: d, tipo: 'num', ...extra });

export const TECLAS: Tecla[] = [
  // Linha 1
  { id: 'n', rotulo: 'n', codigo: 'n', f: 'AMORT', g: '12×', aria: 'n, tempo (número de períodos)', tipo: 'fin' },
  { id: 'i', rotulo: 'i', codigo: 'i', g: '12÷', aria: 'i, juros por período', tipo: 'fin' },
  { id: 'PV', rotulo: 'PV', codigo: 'PV', f: 'NPV', g: 'CF0', aria: 'PV, valor presente', tipo: 'fin' },
  { id: 'PMT', rotulo: 'PMT', codigo: 'PMT', f: 'RND', g: 'CFj', aria: 'PMT, pagamento', tipo: 'fin' },
  { id: 'FV', rotulo: 'FV', codigo: 'FV', f: 'IRR', g: 'Nj', aria: 'FV, valor futuro', tipo: 'fin' },
  { id: 'CHS', rotulo: 'CHS', codigo: 'CHS', g: 'DATE', aria: 'CHS, trocar sinal', tipo: 'func' },
  n('7', { g: 'BEG', aria: '7 (com g: BEG, pagamentos no início)' }),
  n('8', { g: 'END', aria: '8 (com g: END, pagamentos no fim)' }),
  n('9'),
  { id: 'div', rotulo: '÷', codigo: '/', aria: 'dividir', tipo: 'op' },
  // Linha 2
  { id: 'ypx', rotulo: 'yˣ', codigo: 'y^x', g: '√x', aria: 'y elevado a x', tipo: 'func' },
  { id: 'inv', rotulo: '1/x', codigo: '1/x', g: 'eˣ', aria: 'inverso, 1 dividido por x', tipo: 'func' },
  { id: 'pt', rotulo: '%T', codigo: '%T', f: 'SL', g: 'LN', aria: '%T, percentual do total', tipo: 'func' },
  { id: 'dp', rotulo: 'Δ%', codigo: 'Δ%', f: 'SOYD', g: 'FRAC', aria: 'Delta percentual', tipo: 'func' },
  { id: 'pc', rotulo: '%', codigo: '%', f: 'DB', g: 'INTG', aria: 'percentual', tipo: 'func' },
  { id: 'EEX', rotulo: 'EEX', codigo: 'EEX', f: 'FIN', g: 'ΔDYS', aria: 'EEX, expoente', tipo: 'func' },
  n('4', { g: 'D.MY', aria: '4 (com g: data dia, mês e ano)' }),
  n('5', { g: 'M.DY', aria: '5 (com g: data mês, dia e ano)' }),
  n('6'),
  { id: 'mul', rotulo: '×', codigo: '*', aria: 'multiplicar', tipo: 'op' },
  // Linha 3
  { id: 'rdn', rotulo: 'R↓', codigo: 'R↓', aria: 'R, girar a pilha para baixo', tipo: 'func' },
  { id: 'xy', rotulo: 'x≷y', codigo: 'x<>y', f: 'CLΣ', aria: 'trocar x com y', tipo: 'func' },
  { id: 'CLx', rotulo: 'CLx', codigo: 'CLx', f: 'REG', g: 'LSTx', aria: 'CLx, limpar x', tipo: 'func' },
  { id: 'STO', rotulo: 'STO', codigo: 'STO', aria: 'STO, guardar em registrador', tipo: 'func' },
  { id: 'RCL', rotulo: 'RCL', codigo: 'RCL', aria: 'RCL, recuperar registrador', tipo: 'func' },
  { id: 'ENTER', rotulo: 'ENTER', codigo: 'ENTER', aria: 'ENTER', tipo: 'enter', alta: true },
  n('1', { g: 'ŷ,r' }),
  n('2', { g: 'x̄w' }),
  n('3', { g: 'n!' }),
  { id: 'sub', rotulo: '−', codigo: '-', aria: 'subtrair', tipo: 'op' },
  // Linha 4 (a coluna 6 é a metade de baixo do ENTER)
  { id: 'f', rotulo: 'f', codigo: 'f', aria: 'f, segunda função (âmbar)', tipo: 'f' },
  { id: 'g', rotulo: 'g', codigo: 'g', aria: 'g, terceira função (cinza-azulado)', tipo: 'g' },
  { id: 'BEG', rotulo: 'BEG', codigo: 'BEG', aria: 'BEG, pagamentos no início', tipo: 'func' },
  { id: 'END', rotulo: 'END', codigo: 'END', aria: 'END, pagamentos no fim', tipo: 'func' },
  { id: '12x', rotulo: '12×', codigo: '12x', aria: '12 vezes, anos em meses', tipo: 'func' },
  n('0', { g: 'x̄' }),
  { id: 'dot', rotulo: ',', codigo: '.', g: 's', aria: 'vírgula decimal', tipo: 'num' },
  { id: 'sigma', rotulo: 'Σ+', codigo: 'SIGMA+', codigoG: 'SIGMA-', g: 'Σ−', aria: 'Sigma mais, acumular dados', tipo: 'func' },
  { id: 'add', rotulo: '+', codigo: '+', aria: 'somar', tipo: 'op' },
];

/** Teclado físico → código do motor. Backspace/Esc limpam x (CLx). */
export function codigoDoTeclado(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const k = e.key;
  if (/^[0-9]$/.test(k)) return k;
  switch (k) {
    case '.': case ',': return '.';
    case '+': return '+';
    case '-': return '-';
    case '*': case 'x': case 'X': return '*';
    case '/': return '/';
    case 'Enter': return 'ENTER';
    case 'Backspace': case 'Escape': return 'CLx';
    case 'f': case 'F': return 'f';
    case 'g': case 'G': return 'g';
    default: return null;
  }
}

/** Nome falado da tecla: com f/g ativo, é o da função daquela camada (ex.: PV → "NPV"). */
export function rotuloAria(t: Tecla, f: boolean, g: boolean): string {
  if (f && t.tipo !== 'f' && t.tipo !== 'g') {
    if (t.f) return `${t.f}, função f de ${t.rotulo}`;
    if (/^[0-9]$/.test(t.codigo)) return `FIX ${t.codigo}, casas decimais`;
  }
  if (g && t.g && t.tipo !== 'f' && t.tipo !== 'g') return `${t.g}, função g de ${t.rotulo}`;
  return t.aria;
}

