/**
 * Cronograma EXIBIDO/EXPORTADO do Fluxo Completo (Price/SAC/Bullet), em centavos.
 * Regra completa em docs/regra-arredondamento.md. Resumo:
 *  - O motor (core) mantém precisão total (decimal.js) e não é alterado.
 *  - Aqui cada linha é arredondada a centavos (meio para cima) e a ÚLTIMA linha absorve
 *    a diferença: saldo final = 0,00, Σ amortização = principal, Σ juros = juros totais
 *    do motor arredondados e Σ parcelas = total exibido, por construção.
 *  - Price: a parcela é a âncora (todas iguais a PMT arredondada; amortização = parcela − juros).
 *    SAC/Bullet: a amortização é a âncora (parcela = juros + amortização).
 *  - Juros de cada linha = juros precisos do motor arredondados (não recalculados sobre
 *    o saldo arredondado, para não acumular deriva).
 *  - Totais exibidos = somas das linhas exibidas (nunca a soma de valores arredondados
 *    separadamente do total).
 */
import Decimal from 'decimal.js';
import type { FullFlowResult } from './api';

export interface LinhaCronograma {
  numero: number;
  data: string;
  saldoInicial: number;
  juros: number;
  amortizacao: number;
  parcela: number;
  saldoFinal: number;
  carencia: boolean;
  descricao?: string;
}

export interface Cronograma {
  linhas: LinhaCronograma[];
  principal: number;
  totalPago: number;
  totalJuros: number;
  totalAmortizado: number;
  /** Total pago do motor (precisão total) arredondado a centavos, para comparação. */
  totalPagoMotor: number;
  /** totalPago − totalPagoMotor, em centavos (rótulo de transparência; normalmente 0). */
  diferencaVsMotorCentavos: number;
  /** Ajuste aplicado na última linha em relação ao valor arredondado do motor (centavos, parcela). */
  ajusteUltimaParcelaCentavos: number;
  /** Primeira parcela após a carência e última parcela, como exibidas. */
  primeiraParcela: number;
  ultimaParcela: number;
}

const cent = (x: number): number =>
  new Decimal(x).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
const reais = (c: number): number => new Decimal(c).div(100).toNumber();

export function montarCronograma(ff: FullFlowResult): Cronograma {
  const rows = ff.rows;
  const ancoraParcela = ff.amortizationSystem === 'PRICE';
  const n = rows.length;

  const juros: number[] = [];
  const amort: number[] = [];
  const parcela: number[] = [];
  const extra: number[] = [];
  const cap: number[] = [];
  const saldoIni: number[] = [];
  const saldoFim: number[] = [];

  let saldo = n ? cent(rows[0].openingBalance) : 0;
  for (let i = 0; i < n; i++) {
    const r = rows[i];
    const j = cent(r.interest);
    // parcela − juros − amortização: 0 nas linhas normais; −juros na carência com juros
    // capitalizados/diferidos (parcela 0); juros diferidos pagos na 1ª parcela pós-carência.
    const ex = cent(r.totalPayment - r.interest - r.amortization);
    // juros capitalizados ao saldo na linha (carência A/D)
    const cp = cent(r.closingBalance - r.openingBalance + r.amortization);
    let a: number;
    let p: number;
    if (ancoraParcela) {
      p = cent(r.totalPayment);
      a = p - j - ex;
    } else {
      a = cent(r.amortization);
      p = j + a + ex;
    }
    saldoIni.push(saldo);
    juros.push(j); amort.push(a); parcela.push(p); extra.push(ex); cap.push(cp);
    saldo = saldo + cp - a;
    saldoFim.push(saldo);
  }

  let ajuste = 0;
  if (n) {
    const u = n - 1;
    // última linha zera o saldo…
    const aFinal = saldoIni[u] + cap[u];
    const dA = aFinal - amort[u];
    amort[u] = aFinal;
    parcela[u] += dA;
    saldoFim[u] = 0;
    // …e fecha os juros totais do motor
    const somaJ = juros.reduce((s, x) => s + x, 0);
    const dJ = cent(ff.totalInterest) - somaJ;
    juros[u] += dJ;
    parcela[u] += dJ;
    ajuste = dA + dJ;
  }

  const linhas: LinhaCronograma[] = rows.map((r, i) => ({
    numero: r.periodNumber,
    data: r.date,
    saldoInicial: reais(saldoIni[i]),
    juros: reais(juros[i]),
    amortizacao: reais(amort[i]),
    parcela: reais(parcela[i]),
    saldoFinal: reais(saldoFim[i]),
    carencia: r.isGracePeriod,
    descricao: r.description,
  }));

  const soma = (v: number[]) => v.reduce((s, x) => s + x, 0);
  const totalPagoC = soma(parcela);
  const totalPagoMotorC = cent(ff.totalPayments);
  const primeira = linhas.find(l => !l.carencia) ?? linhas[0];
  return {
    linhas,
    principal: n ? reais(saldoIni[0]) : 0,
    totalPago: reais(totalPagoC),
    totalJuros: reais(soma(juros)),
    totalAmortizado: reais(soma(amort)),
    totalPagoMotor: reais(totalPagoMotorC),
    diferencaVsMotorCentavos: totalPagoC - totalPagoMotorC,
    ajusteUltimaParcelaCentavos: ajuste,
    primeiraParcela: primeira ? primeira.parcela : 0,
    ultimaParcela: n ? linhas[n - 1].parcela : 0,
  };
}
