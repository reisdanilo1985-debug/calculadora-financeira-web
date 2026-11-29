/**
 * Aritmética do emulador RPN: Decimal com 50 dígitos internos; a pilha e os
 * registradores guardam 10 dígitos significativos (como a calculadora real).
 */
import DecimalBase from 'decimal.js';

export const D = DecimalBase.clone({
  precision: 50,
  rounding: DecimalBase.ROUND_HALF_UP,
  toExpNeg: -999,
  toExpPos: 999,
});
export type Dec = InstanceType<typeof D>;

export const ZERO = new D(0);
export const UM = new D(1);
export const CEM = new D(100);

/** Arredonda para 10 dígitos significativos (valor armazenado na pilha). */
export function r10(x: Dec): Dec {
  if (x.isZero()) return ZERO;
  return x.toSignificantDigits(10, D.ROUND_HALF_UP);
}

/** Verdadeiro se |x| >= 1e100 (estouro do mostrador/registrador). */
export function estoura(x: Dec): boolean {
  return !x.isFinite() || x.abs().gte('1e100');
}

/** Arredonda para n casas decimais (meio para cima, em módulo). */
export function arredondar(x: Dec, casas: number): Dec {
  return x.toDecimalPlaces(casas, D.ROUND_HALF_UP);
}
