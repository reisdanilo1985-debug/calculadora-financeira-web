/**
 * Cronograma EXIBIDO/EXPORTADO do Fluxo Completo (Price/SAC/Bullet), em centavos.
 * Regra completa em docs/regra-arredondamento.md. Resumo:
 *  - O motor (core) mantém precisão total (decimal.js) e não é alterado.
 *  - Juros (e juros diferidos) de cada linha = arredondamento ACUMULADO dos juros precisos
 *    do motor: Σ juros = juros totais do motor arredondados, cada linha a ≤ 1 centavo do exato.
 *  - Price: a parcela é a âncora (todas iguais a PMT arredondada); SAC/Bullet: a amortização
 *    é a âncora. A última linha absorve a diferença (saldo final 0,00, Σ amortização =
 *    principal + juros capitalizados).
 *  - Se a âncora faria alguma linha negativa (saldo, amortização ou parcela) ou deixaria a
 *    última parcela longe das demais (principal muito pequeno para o prazo, p.ex. R$ 100 em
 *    600 parcelas), a amortização passa a ser o arredondamento acumulado da amortização
 *    precisa: os centavos se distribuem ao longo do prazo, nada fica negativo.
 *  - Carência: juros capitalizados (A/D) e juros diferidos (B) aparecem em colunas próprias;
 *    identidade de cada linha: parcela = juros − capitalizados − diferidos + diferidos pagos
 *    + amortização. Os diferidos pagos na 1ª parcela pós-carência = Σ diferidos exibidos.
 *  - Totais exibidos = somas das linhas exibidas (nunca soma de valores arredondados
 *    separadamente do total).
 */
import Decimal from 'decimal.js';
import type { FullFlowResult } from './api';

export interface LinhaCronograma {
  numero: number;
  data: string;
  saldoInicial: number;
  juros: number;
  /** Juros somados ao saldo na linha (carência A/D). */
  capitalizado: number;
  /** Juros devidos e não pagos na linha, a liquidar na 1ª parcela pós-carência (carência B). */
  diferido: number;
  /** Juros diferidos liquidados nesta parcela. */
  diferidoPago: number;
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
  /** Inclui os juros capitalizados na carência (A/D): Σ amortização = principal + capitalizados. */
  totalAmortizado: number;
  totalCapitalizado: number;
  totalDiferido: number;
  /** Total pago do motor (precisão total) arredondado a centavos, para comparação. */
  totalPagoMotor: number;
  /** totalPago − totalPagoMotor, em centavos (rótulo de transparência; normalmente 0). */
  diferencaVsMotorCentavos: number;
  /** Ajuste aplicado na última linha em relação ao valor arredondado do motor (centavos, parcela). */
  ajusteUltimaParcelaCentavos: number;
  /** true quando a âncora (parcela/amortização fixa) tornaria uma linha negativa e os centavos foram distribuídos. */
  centavosDistribuidos: boolean;
  /** Primeira parcela após a carência e última parcela, como exibidas. */
  primeiraParcela: number;
  ultimaParcela: number;
}

const D = (x: number | Decimal) => new Decimal(x);
const cent = (x: number | Decimal): number =>
  D(x).mul(100).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
const reais = (c: number): number => new Decimal(c).div(100).toNumber();

/** Arredondamento acumulado: a soma das partes = arredondamento da soma; cada parte a ≤ 1 centavo. */
function acumulado(vals: Decimal[]): number[] {
  const out: number[] = [];
  let cum = D(0);
  let prev = 0;
  for (const v of vals) {
    cum = cum.plus(v);
    const c = cent(cum);
    out.push(c - prev);
    prev = c;
  }
  return out;
}

export function montarCronograma(ff: FullFlowResult): Cronograma {
  const rows = ff.rows;
  const ancoraParcela = ff.amortizationSystem === 'PRICE';
  const n = rows.length;
  const principalC = n ? cent(rows[0].openingBalance) : 0;

  // Grandezas precisas do motor, por linha
  const I = rows.map(r => D(r.interest));
  const capEx = rows.map((r, i) => {
    const c = D(r.closingBalance).minus(r.openingBalance).plus(r.amortization);
    return r.isGracePeriod && c.gt(0) ? c : D(0);
  });
  // carência B: sem pagamento e sem capitalização → juros diferidos
  const defFlag = rows.map((r, i) => r.isGracePeriod && capEx[i].isZero() && D(r.totalPayment).isZero());
  const defPagoEx = rows.map((r, i) =>
    r.isGracePeriod ? D(0) : Decimal.max(D(r.totalPayment).minus(r.amortization).minus(r.interest), D(0)));

  const J = acumulado(I);
  const cap = J.map((j, i) => (capEx[i].gt(0) ? j : 0));
  const dif = J.map((j, i) => (defFlag[i] ? j : 0));
  // Juros diferidos pagos = Σ diferidos exibidos, na linha onde o motor os liquida
  const totalDif = dif.reduce((s, x) => s + x, 0);
  const defPago: number[] = rows.map(() => 0);
  if (totalDif > 0) {
    const k = defPagoEx.findIndex(v => v.gt(0));
    if (k >= 0) defPago[k] = totalDif;
  }

  const pmtC = (() => {
    const k = rows.findIndex(r => !r.isGracePeriod);
    return k < 0 ? 0 : cent(D(rows[k].totalPayment).minus(defPagoEx[k]));
  })();

  /** Monta amortização/parcela/saldo dado um vetor de amortizações-âncora (centavos) */
  const montar = (aAncora: number[]) => {
    const amort: number[] = [];
    const saldoIni: number[] = [];
    const saldoFim: number[] = [];
    let saldo = principalC;
    for (let i = 0; i < n; i++) {
      saldoIni.push(saldo);
      const a = i === n - 1 ? saldo + cap[i] : aAncora[i];
      amort.push(a);
      saldo = saldo + cap[i] - a;
      saldoFim.push(saldo);
    }
    const parcela = rows.map((_, i) => J[i] - cap[i] - dif[i] + defPago[i] + amort[i]);
    return { amort, parcela, saldoIni, saldoFim };
  };
  const invalido = (m: ReturnType<typeof montar>): boolean =>
    m.amort.some(x => x < 0) || m.parcela.some(x => x < 0) || m.saldoFim.some(x => x < 0);

  const aMotor = rows.map(r => D(r.amortization));
  // âncora (parcela fixa no Price; amortização do motor no SAC/Bullet)
  const aAnc = rows.map((r, i) => {
    if (r.isGracePeriod) return 0;
    return ancoraParcela ? pmtC - J[i] : cent(aMotor[i]);
  });
  let m = montar(aAnc);
  const u = n - 1;
  const desvioUltima = n > 1 ? Math.abs(m.parcela[u] - m.parcela[u - 1]) : 0;
  const ancoraRuim =
    invalido(m) ||
    (ancoraParcela && n > 1 && !rows[u - 1].isGracePeriod && desvioUltima > Math.max(2, Math.round(m.parcela[u - 1] * 0.01)));
  let distribuido = false;
  if (n && ancoraRuim) {
    // distribui os centavos: arredondamento acumulado da amortização precisa
    m = montar(acumulado(aMotor));
    distribuido = true;
  }
  const { amort, parcela, saldoIni, saldoFim } = m;
  const ajuste = n ? (distribuido ? 0 : amort[u] - aAnc[u]) : 0;

  const linhas: LinhaCronograma[] = rows.map((r, i) => ({
    numero: r.periodNumber,
    data: r.date,
    saldoInicial: reais(saldoIni[i]),
    juros: reais(J[i]),
    capitalizado: reais(cap[i]),
    diferido: reais(dif[i]),
    diferidoPago: reais(defPago[i]),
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
    principal: reais(principalC),
    totalPago: reais(totalPagoC),
    totalJuros: reais(soma(J)),
    totalAmortizado: reais(soma(amort)),
    totalCapitalizado: reais(soma(cap)),
    totalDiferido: reais(soma(dif)),
    totalPagoMotor: reais(totalPagoMotorC),
    diferencaVsMotorCentavos: totalPagoC - totalPagoMotorC,
    ajusteUltimaParcelaCentavos: ajuste,
    centavosDistribuidos: distribuido,
    primeiraParcela: primeira ? primeira.parcela : 0,
    ultimaParcela: n ? linhas[n - 1].parcela : 0,
  };
}

export interface ColunaCronograma {
  chave: 'saldoInicial' | 'juros' | 'capitalizado' | 'diferido' | 'diferidoPago' | 'amortizacao' | 'parcela' | 'saldoFinal';
  rotulo: string;
}

/** Colunas numéricas do cronograma (tela, PDF, Excel); capitalizado/diferido só quando existem. */
export function colunasCronograma(c: Cronograma): ColunaCronograma[] {
  const cols: ColunaCronograma[] = [
    { chave: 'saldoInicial', rotulo: 'Saldo devedor' },
    { chave: 'juros', rotulo: 'Juros' },
  ];
  if (c.totalCapitalizado > 0) cols.push({ chave: 'capitalizado', rotulo: 'Juros capitalizados' });
  if (c.totalDiferido > 0) {
    cols.push({ chave: 'diferido', rotulo: 'Juros diferidos' });
    cols.push({ chave: 'diferidoPago', rotulo: 'Diferidos pagos' });
  }
  cols.push(
    { chave: 'amortizacao', rotulo: 'Amortização' },
    { chave: 'parcela', rotulo: 'Parcela' },
    { chave: 'saldoFinal', rotulo: 'Saldo final' },
  );
  return cols;
}

/** Nota de regra exibida sob a tabela e nas exportações. */
export function notaCronograma(c: Cronograma): string {
  const partes = [
    c.centavosDistribuidos
      ? 'Valores arredondados a centavos; como o principal é pequeno para o prazo, os centavos foram distribuídos entre as parcelas (nenhuma linha negativa; saldo final 0,00).'
      : 'Cada linha arredondada a centavos; a última parcela absorve a diferença (saldo final 0,00).',
  ];
  if (c.totalCapitalizado > 0) partes.push('Juros capitalizados na carência somam-se ao saldo e são amortizados depois: Σ amortização = principal + capitalizados.');
  if (c.totalDiferido > 0) partes.push('Juros diferidos da carência são pagos na 1ª parcela após a carência.');
  return partes.join(' ');
}
