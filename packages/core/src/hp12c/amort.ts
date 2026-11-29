/**
 * Amortização (f AMORT) — funções puras.
 * Convenção de sinais da calculadora: juros e principal saem com o sinal do PMT
 * (para quem paga: negativos); o saldo (PV) tem o sinal do PV.
 * Cada parcela tem os juros arredondados para `casas` (como a 12C, que usa o
 * número de casas do mostrador). No modo BEG o 1º pagamento não tem juros.
 */
import { CEM, Dec, ZERO, arredondar } from './numero';
import { ErroHP } from './erros';

export interface ResultadoAmort {
  juros: Dec;
  principal: Dec;
  saldo: Dec;
}

export function amortizar(p: {
  saldo: Dec;
  pmt: Dec;
  /** percentual por período */
  i: Dec;
  begin: boolean;
  /** pagamentos já amortizados antes desta chamada */
  jaAmortizados: number;
  /** quantos pagamentos amortizar agora */
  quantidade: number;
  casas: number;
}): ResultadoAmort {
  if (!Number.isInteger(p.quantidade) || p.quantidade < 0 || p.quantidade > 9999) throw new ErroHP(0);
  const taxa = p.i.div(CEM);
  let saldo = p.saldo;
  let juros = ZERO;
  let principal = ZERO;
  for (let k = 0; k < p.quantidade; k++) {
    const primeiroBeg = p.begin && p.jaAmortizados + k === 0;
    const jk = primeiroBeg ? ZERO : arredondar(saldo.times(taxa), p.casas).neg();
    const pk = p.pmt.minus(jk);
    saldo = saldo.plus(pk);
    juros = juros.plus(jk);
    principal = principal.plus(pk);
  }
  return { juros, principal, saldo };
}
