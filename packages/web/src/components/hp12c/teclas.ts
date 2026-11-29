/**
 * Layout 10 colunas × 4 linhas, fiel à 12C (paisagem).
 * Prefixo f/g: legendas no corpo (f) e na faixa inferior da tecla (g).
 * Funções ainda não no motor vão com fEmBreve/gEmBreve/emBreve — a tecla aparece e o toque avisa "em breve".
 */

export type TipoTecla = 'num' | 'op' | 'fin' | 'func' | 'enter' | 'f' | 'g';

export interface Tecla {
  id: string;
  /** texto na face da tecla */
  rotulo: string;
  /** código enviado ao motor (sem f/g) */
  codigo: string;
  /** legenda f (acima, no corpo) e g (faixa inferior da tecla) */
  f?: string;
  g?: string;
  /** código direto enviado quando g está ativo e a tecla não é uma tecla g do motor (ex.: Σ−) */
  codigoG?: string;
  /** nome falado (leitor de tela) */
  aria: string;
  tipo: TipoTecla;
  /** ocupa duas linhas (ENTER) */
  alta?: boolean;
  /** rótulo em itálico serifado (yˣ, 1/x, x↔y, CLx na HP real) */
  serif?: boolean;
  /** toque primário ainda não implementado */
  emBreve?: boolean;
  /** f+tecla ainda não implementado (a legenda f é só visual) */
  fEmBreve?: boolean;
  /** g+tecla ainda não implementado (a legenda g é só visual) */
  gEmBreve?: boolean;
}

const n = (d: string, extra: Partial<Tecla> = {}): Tecla => ({ id: d, rotulo: d, codigo: d, aria: d, tipo: 'num', ...extra });

export const TECLAS: Tecla[] = [
  // Linha 1
  { id: 'n', rotulo: 'n', codigo: 'n', f: 'AMORT', g: '12×', aria: 'n, tempo (número de períodos)', tipo: 'fin' },
  { id: 'i', rotulo: 'i', codigo: 'i', f: 'INT', g: '12÷', aria: 'i, juros por período', tipo: 'fin', fEmBreve: true },
  { id: 'PV', rotulo: 'PV', codigo: 'PV', f: 'NPV', g: 'CF0', aria: 'PV, valor presente', tipo: 'fin' },
  { id: 'PMT', rotulo: 'PMT', codigo: 'PMT', f: 'RND', g: 'CFj', aria: 'PMT, pagamento', tipo: 'fin' },
  { id: 'FV', rotulo: 'FV', codigo: 'FV', f: 'IRR', g: 'Nj', aria: 'FV, valor futuro', tipo: 'fin' },
  { id: 'CHS', rotulo: 'CHS', codigo: 'CHS', g: 'DATE', aria: 'CHS, trocar sinal', tipo: 'func' },
  n('7', { g: 'BEG', aria: '7 (com g: BEG, pagamentos no início)' }),
  n('8', { g: 'END', aria: '8 (com g: END, pagamentos no fim)' }),
  n('9', { g: 'MEM', aria: '9 (com g: MEM, memória)', gEmBreve: true }),
  { id: 'div', rotulo: '÷', codigo: '/', aria: 'dividir', tipo: 'op' },
  // Linha 2
  { id: 'ypx', rotulo: 'yˣ', codigo: 'y^x', f: 'PRICE', g: '√x', aria: 'y elevado a x', tipo: 'func', fEmBreve: true, serif: true },
  { id: 'inv', rotulo: '1/x', codigo: '1/x', f: 'YTM', g: 'eˣ', aria: 'inverso, 1 dividido por x', tipo: 'func', fEmBreve: true, serif: true },
  { id: 'pt', rotulo: '%T', codigo: '%T', f: 'SL', g: 'LN', aria: '%T, percentual do total', tipo: 'func' },
  { id: 'dp', rotulo: 'Δ%', codigo: 'Δ%', f: 'SOYD', g: 'FRAC', aria: 'Delta percentual', tipo: 'func' },
  { id: 'pc', rotulo: '%', codigo: '%', f: 'DB', g: 'INTG', aria: 'percentual', tipo: 'func' },
  { id: 'EEX', rotulo: 'EEX', codigo: 'EEX', g: 'ΔDYS', aria: 'EEX, expoente', tipo: 'func' },
  n('4', { g: 'D.MY', aria: '4 (com g: data dia, mês e ano)' }),
  n('5', { g: 'M.DY', aria: '5 (com g: data mês, dia e ano)' }),
  n('6', { g: 'x̄w', aria: '6 (com g: x̄w, média ponderada)' }),
  { id: 'mul', rotulo: '×', codigo: '*', aria: 'multiplicar', tipo: 'op' },
  // Linha 3
  { id: 'rs', rotulo: 'R/S', codigo: 'R/S', f: 'P/R', g: 'PSE', aria: 'R/S, executar ou parar programa', tipo: 'func', emBreve: true, fEmBreve: true, gEmBreve: true },
  { id: 'SST', rotulo: 'SST', codigo: 'SST', f: 'Σ', g: 'BST', aria: 'SST, passo a passo', tipo: 'func', emBreve: true, gEmBreve: true },
  { id: 'rdn', rotulo: 'R↓', codigo: 'R↓', f: 'PRGM', g: 'GTO', aria: 'R, girar a pilha para baixo', tipo: 'func', fEmBreve: true, gEmBreve: true },
  { id: 'xy', rotulo: 'x↔y', codigo: 'x<>y', f: 'FIN', g: 'x≤y', aria: 'trocar x com y', tipo: 'func', gEmBreve: true, serif: true },
  { id: 'CLx', rotulo: 'CLx', codigo: 'CLx', f: 'REG', g: 'x=0', aria: 'CLx, limpar x', tipo: 'func', gEmBreve: true, serif: true },
  { id: 'ENTER', rotulo: 'ENTER', codigo: 'ENTER', g: 'LSTx', aria: 'ENTER', tipo: 'enter', alta: true },
  n('1', { g: 'x̂,r', aria: '1 (com g: x̂,r, estimativa de x)' }),
  n('2', { g: 'ŷ,r', aria: '2 (com g: ŷ,r, estimativa de y)' }),
  n('3', { g: 'n!' }),
  { id: 'sub', rotulo: '−', codigo: '-', aria: 'subtrair', tipo: 'op' },
  // Linha 4 (coluna 6 = metade de baixo do ENTER)
  { id: 'ON', rotulo: 'ON', codigo: 'ON', aria: 'ON, ligar (seguido da tecla decimal troca o formato do visor)', tipo: 'func' },
  { id: 'f', rotulo: 'f', codigo: 'f', aria: 'f, segunda função (laranja)', tipo: 'f' },
  { id: 'g', rotulo: 'g', codigo: 'g', aria: 'g, terceira função (azul)', tipo: 'g' },
  { id: 'STO', rotulo: 'STO', codigo: 'STO', aria: 'STO, guardar em registrador', tipo: 'func' },
  { id: 'RCL', rotulo: 'RCL', codigo: 'RCL', aria: 'RCL, recuperar registrador', tipo: 'func' },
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

/** O toque deve só avisar "em breve" (e ainda assim ir ao motor para limpar o prefixo f/g). */
export function toqueEmBreve(t: Tecla, f: boolean, g: boolean): boolean {
  if (f && t.fEmBreve) return true;
  if (g && t.gEmBreve) return true;
  if (!f && !g && t.emBreve) return true;
  return false;
}
