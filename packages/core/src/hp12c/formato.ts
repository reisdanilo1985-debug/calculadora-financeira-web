import { D, Dec } from './numero';

function agrupar(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Notação científica do mostrador (p. 76 do manual): mantissa de 7 dígitos (1 antes da vírgula) e expoente de
 * dois dígitos; espaço antes do expoente positivo, sinal "-" antes do negativo. Ex.: "1,487456 01", "9,999999 99".
 */
function formatarCientifica(x: Dec): string {
  const neg = x.isNeg();
  const a = x.abs();
  let e = a.isZero() ? 0 : a.e;
  let m = a.div(new D(10).pow(e)).toDecimalPlaces(6, D.ROUND_HALF_UP);
  if (m.gte(10)) { m = m.div(10).toDecimalPlaces(6, D.ROUND_HALF_UP); e += 1; }
  if (e > 99) { e = 99; m = new D('9.999999'); } // saturação (p. 77): 9,999999 99
  const exp = String(Math.abs(e)).padStart(2, '0');
  return `${neg ? '-' : ''}${m.toFixed(6).replace('.', ',')}${e < 0 ? '-' : ' '}${exp}`;
}

/**
 * Exibe x em FIX `casas`, separador decimal vírgula e milhar com ponto (pt-BR).
 * O mostrador tem 10 dígitos (p. 75): parte inteira + casas ≤ 10 (FIX 9 de 14,8745632 mostra 8 casas);
 * o que não cabe em 10 dígitos vai para notação científica.
 */
export function formatarFix(x: Dec, casas: number): string {
  if (x.abs().gte('1e10')) return formatarCientifica(x);
  const inteiros = Math.max(1, x.abs().trunc().toFixed(0).length);
  const c = Math.min(casas, 10 - inteiros);
  let s = x.toFixed(c, D.ROUND_HALF_UP);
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
