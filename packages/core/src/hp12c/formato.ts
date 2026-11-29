import { D, Dec } from './numero';

/** Padrão da 12C original (1,234.56) ou brasileiro (1.234,56). */
export type FormatoDecimal = 'HP' | 'BR';

function agrupar(inteiro: string, milhar: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, milhar);
}

/** Exibe x em FIX `casas`. Padrão HP: ponto decimal e vírgula de milhar. */
export function formatarFix(x: Dec, casas: number, formato: FormatoDecimal = 'HP'): string {
  const dec = formato === 'HP' ? '.' : ',';
  const mil = formato === 'HP' ? ',' : '.';
  if (x.abs().gte('1e10')) {
    // Notação científica quando não cabe em 10 dígitos inteiros.
    const [m, e] = x.toExponential(Math.min(casas, 6)).split('e');
    return `${m.replace('.', dec)}e${e.replace('+', '')}`;
  }
  let s = x.toFixed(casas, D.ROUND_HALF_UP);
  let neg = false;
  if (s.startsWith('-')) {
    neg = true;
    s = s.slice(1);
  }
  const [i, f] = s.split('.');
  const out = agrupar(i, mil) + (f !== undefined ? dec + f : '');
  if (neg && /[1-9]/.test(s)) return '-' + out;
  return out;
}

/** Exibe o texto digitado (mantissa com '.') com agrupamento no formato ativo. */
export function formatarEntrada(mant: string, neg: boolean, exp: string | null, expNeg: boolean, formato: FormatoDecimal = 'HP'): string {
  const dec = formato === 'HP' ? '.' : ',';
  const mil = formato === 'HP' ? ',' : '.';
  const [i, f] = mant.split('.');
  let s = agrupar(i || '0', mil) + (f !== undefined ? dec + f : '');
  if (neg) s = '-' + s;
  if (exp !== null) s += ` ${expNeg ? '-' : ''}${exp.padStart(2, '0')}`;
  return s;
}
