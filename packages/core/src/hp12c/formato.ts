import { D, Dec } from './numero';

function agrupar(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Exibe x em FIX `casas`, separador decimal vírgula e milhar com ponto (pt-BR). */
export function formatarFix(x: Dec, casas: number): string {
  if (x.abs().gte('1e10')) {
    // Notação científica quando não cabe em 10 dígitos inteiros.
    const [m, e] = x.toExponential(Math.min(casas, 6)).split('e');
    return `${m.replace('.', ',')}e${e.replace('+', '')}`;
  }
  let s = x.toFixed(casas, D.ROUND_HALF_UP);
  let neg = false;
  if (s.startsWith('-')) {
    neg = true;
    s = s.slice(1);
  }
  const [i, f] = s.split('.');
  const out = agrupar(i) + (f !== undefined ? ',' + f : '');
  if (neg && /[1-9]/.test(s)) return '-' + out;
  return out;
}

/** Exibe o texto digitado (mantissa com '.') com agrupamento e vírgula. */
export function formatarEntrada(mant: string, neg: boolean, exp: string | null, expNeg: boolean): string {
  const [i, f] = mant.split('.');
  let s = agrupar(i || '0') + (f !== undefined ? ',' + f : '');
  if (neg) s = '-' + s;
  if (exp !== null) s += ` ${expNeg ? '-' : ''}${exp.padStart(2, '0')}`;
  return s;
}
