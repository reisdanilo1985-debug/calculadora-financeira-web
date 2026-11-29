/**
 * Amortização (f AMORT) — funções puras.
 * Convenção de sinais da calculadora (Apêndice D, p. 191): INTj = |PVj−1 × i|RND × (sinal de PMT) — os juros
 * saem SEMPRE com o sinal do PMT (qualquer que seja o sinal do saldo); o principal é PMT − INTj; o saldo (PV)
 * é atualizado por PVj = PVj−1 + PRNj.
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
  if (!Number.isInteger(p.quantidade) || p.quantidade < 0 || p.quantidade > 9999) throw new ErroHP(5);
  const taxa = p.i.div(CEM);
  // A 12C trabalha com os valores já arredondados ao mostrador: PMT, juros, principal e saldo.
  const pmt = arredondar(p.pmt, p.casas);
  let saldo = arredondar(p.saldo, p.casas);
  let juros = ZERO;
  let principal = ZERO;
  for (let k = 0; k < p.quantidade; k++) {
    const primeiroBeg = p.begin && p.jaAmortizados + k === 0;
    const jk = primeiroBeg ? ZERO : arredondar(saldo.times(taxa).abs(), p.casas).times(pmt.isNeg() ? -1 : 1);
    const pk = arredondar(pmt.minus(jk), p.casas);
    saldo = arredondar(saldo.plus(pk), p.casas);
    juros = juros.plus(jk);
    principal = principal.plus(pk);
  }
  return { juros, principal, saldo };
}
