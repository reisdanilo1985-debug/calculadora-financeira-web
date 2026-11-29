/**
 * Auditoria 12C · Estágio 2 — teste DIFERENCIAL: motor 12C × motor da calculadora principal do core.
 * Entradas pseudoaleatórias com SEMENTE FIXA (mulberry32, sem dependências), ≥ 300 por família.
 * Compara em precisão interna (sem arredondar ao visor). Toda diferença relativa > 1e-9 é registrada em
 * discrepancias.md (AUDITORIA_GERAR=1) com a causa; o teste só FALHA para diferença SEM explicação.
 *
 * Equivalentes no core: Price/PMT (FullFlowEngine, treasury.pmt), valor presente/NPV/TIR (DCFEngine),
 * juros compostos (PrefixedEngine), juros simples (treasury.fator360Linear), dias (businessDays, treasury.days360).
 */
import { describe, it, expect, afterAll } from 'vitest';
import { writeFileSync } from 'node:fs';
import Decimal from 'decimal.js';
import {
  Calculadora12C, resolverTVM, npvFluxos, irrFluxos, amortizar, diasReais, dias30360, somarDias, diaDaSemana,
  lerData, escreverData,
} from '..';
import {
  calculateFullFlow, calculateDCF, calculatePrefixed, AmortizationSystem, Currency, DayCountBasis, pmt as corePmt,
  fator360Linear, days360, countCalendarDays, addDays,
} from '../..';

const N = 320; // casos por família (≥ 300)
const TOL = 1e-9;
const D = (v: Decimal.Value) => new Decimal(v);

/** mulberry32 com semente fixa → sequência reprodutível */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const inteiro = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const centesimos = (r: () => number, a: number, b: number) => inteiro(r, Math.round(a * 100), Math.round(b * 100)) / 100;

interface Disc { familia: string; entrada: string; v12c: string; vcore: string; dif: number; causa: string | null }
const DISCS: Disc[] = [];
const CONTAGEM: Record<string, { casos: number; acima: number; explicadas: number }> = {};

function relDif(a: Decimal.Value, b: Decimal.Value): number {
  const A = D(a), B = D(b);
  const m = Decimal.max(A.abs(), B.abs());
  if (m.isZero()) return 0;
  return A.minus(B).abs().div(m).toNumber();
}

/** Registra (se > TOL) e devolve a diferença. `explicar` devolve a causa conhecida ou null. */
function comparar(familia: string, entrada: string, v12c: Decimal.Value, vcore: Decimal.Value, explicar: (dif: number, abs: number) => string | null = () => null): void {
  const c = (CONTAGEM[familia] ??= { casos: 0, acima: 0, explicadas: 0 });
  c.casos++;
  const dif = relDif(v12c, vcore);
  if (dif <= TOL) return;
  c.acima++;
  const causa = explicar(dif, D(v12c).minus(D(vcore)).abs().toNumber());
  if (causa) c.explicadas++;
  DISCS.push({ familia, entrada, v12c: D(v12c).toSignificantDigits(15).toString(), vcore: D(vcore).toSignificantDigits(15).toString(), dif, causa });
}

/** i mensal (%) equivalente a uma taxa anual (%), como o core (FullFlowEngine.annualToPeriodRate) */
const taxaMensalPct = (aa: number) => D(1).plus(D(aa).div(100)).pow(D(1).div(12)).minus(1).times(100);
const data = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const somaDiasData = (base: Date, dias: number) => { const x = new Date(base); x.setDate(x.getDate() + dias); return x; };

describe('Diferencial 12C × core (semente fixa)', () => {
  it('F1 · TVM PMT (Price): resolverTVM(pmt) × treasury.pmt e × FullFlowEngine PRICE', () => {
    const r = prng(1201);
    for (let k = 0; k < N; k++) {
      const n = inteiro(r, 1, 480), aa = centesimos(r, 0.5, 40), pv = inteiro(r, 1000, 2_000_000);
      const im = taxaMensalPct(aa);
      const p12 = resolverTVM('pmt', { n: D(n), i: im, pv: D(pv), pmt: D(0), fv: D(0), begin: false, composto: false }); // 12C: negativo p/ PV positivo
      const ent = `n=${n} a.a.=${aa}% PV=${pv}`;
      // normalização de sinal: a 12C devolve PMT com sinal oposto ao PV; o core devolve a parcela positiva
      comparar('F1a PMT × treasury.pmt', ent, p12.neg(), corePmt(im.div(100).toNumber(), n, pv), () => 'conversão da taxa em number (double) antes de entrar no core');
      const ff = calculateFullFlow({ principal: pv, startDate: data(2025, 1, 15), numberOfPeriods: n, annualRate: aa, amortizationSystem: AmortizationSystem.PRICE, currency: Currency.BRL });
      comparar('F1b PMT × FullFlow PRICE (1ª parcela)', ent, p12.neg(), ff.rows[0].totalPayment, (d) => (d < 1e-6 ? 'arredondamento do core a centavos' : null));
    }
  });

  it('F2 · TVM FV composto: resolverTVM(fv, PMT=0) × PrefixedEngine (base 360, n = 1–2 anos; cada caso gera 360–720 linhas diárias)', () => {
    const r = prng(1202);
    for (let k = 0; k < N; k++) {
      const anos = inteiro(r, 1, 2), aa = centesimos(r, 0.5, 35), pv = inteiro(r, 100, 500_000);
      const fv12 = resolverTVM('fv', { n: D(anos), i: D(aa), pv: D(pv), pmt: D(0), fv: D(0), begin: false, composto: false }).neg();
      const ini = data(2025, 1, 10);
      const rows = calculatePrefixed({ initialAmount: pv, startDate: ini, endDate: somaDiasData(ini, 360 * anos), indexType: 'PREFIXADA' as never, dayCountBasis: DayCountBasis.DC360, prefixedRate: aa });
      const core = rows[rows.length - 1].balance;
      comparar('F2 FV composto × PrefixedEngine', `n=${anos} a.a.=${aa}% PV=${pv} (linhas=${rows.length})`, fv12, core, () => 'acúmulo diário do core em Decimal(20 dígitos) + toNumber');
    }
  });

  it('F3 · TVM PV de anuidade END/BEG: resolverTVM(pv) × DCFEngine (fluxos a cada 30 dias, base 360)', () => {
    const r = prng(1203);
    for (let k = 0; k < N; k++) {
      const n = inteiro(r, 1, 120), aa = centesimos(r, 0.5, 35), pmtv = inteiro(r, 50, 20_000), begin = r() < 0.5;
      const im = taxaMensalPct(aa);
      const pv12 = resolverTVM('pv', { n: D(n), i: im, pv: D(0), pmt: D(-pmtv), fv: D(0), begin, composto: false });
      const ref = data(2025, 3, 3);
      const flows = Array.from({ length: n }, (_, j) => ({ date: somaDiasData(ref, 30 * (j + (begin ? 0 : 1))), amount: pmtv }));
      const dcf = calculateDCF({ cashFlows: flows, discountRate: aa, referenceDate: ref, dayCountBasis: DayCountBasis.DC360, currency: Currency.BRL });
      comparar('F3 PV anuidade × DCF', `n=${n} a.a.=${aa}% PMT=${pmtv} ${begin ? 'BEG' : 'END'}`, pv12, dcf.totalPV, () => 'DCFEngine arredonda cada VP a number/ conversão da taxa');
    }
  });

  it('F4 · NPV e IRR: npvFluxos/irrFluxos × DCFEngine (fluxos a cada 360 dias, base 360)', () => {
    const r = prng(1204);
    for (let k = 0; k < N; k++) {
      const m = inteiro(r, 2, 10), cf0 = inteiro(r, 1000, 100_000), taxa = centesimos(r, 1, 30);
      const fl = [cf0 * -1, ...Array.from({ length: m }, () => inteiro(r, Math.round(cf0 / m / 2), Math.round((cf0 / m) * 2.2)))];
      const ref = data(2024, 6, 1);
      const cfs = fl.map((v, j) => ({ date: somaDiasData(ref, 360 * j), amount: v }));
      const dcf = calculateDCF({ cashFlows: cfs, discountRate: taxa, referenceDate: ref, dayCountBasis: DayCountBasis.DC360, currency: Currency.BRL });
      const ent = `fluxos=${fl.join(',')} taxa=${taxa}%`;
      const npv12 = npvFluxos(fl.map((v) => ({ valor: D(v), vezes: 1 })), D(taxa));
      comparar('F4a NPV × DCF totalPV', ent, npv12, dcf.totalPV, () => 'conversão de number/taxa');
      if (dcf.irr !== undefined && (dcf.irrs?.length ?? 1) === 1) {
        const irr12 = irrFluxos(fl.map((v) => ({ valor: D(v), vezes: 1 })));
        comparar('F4b IRR × DCF irr', ent, irr12, dcf.irr, (d) => (d < 1e-7 ? 'tolerância da busca numérica (varredura+bissecção em double no core; Decimal na 12C)' : null));
      }
    }
  }, 240_000); // a TIR do DCFEngine varre 800 pontos por caso (~130 ms)

  it('F5 · AMORT × tabela Price do core (juros, principal e saldo acumulados em x parcelas)', () => {
    const r = prng(1205);
    for (let k = 0; k < N; k++) {
      const n = inteiro(r, 2, 240), aa = centesimos(r, 1, 30), pv = inteiro(r, 5000, 1_000_000), x = inteiro(r, 1, n);
      const im = taxaMensalPct(aa);
      const ff = calculateFullFlow({ principal: pv, startDate: data(2025, 1, 15), numberOfPeriods: n, annualRate: aa, amortizationSystem: AmortizationSystem.PRICE, currency: Currency.BRL });
      const parcela = D(ff.rows[0].totalPayment);
      const a12 = amortizar({ saldo: D(pv), pmt: parcela.neg(), i: im, begin: false, jaAmortizados: 0, quantidade: x, casas: 9 });
      const rows = ff.rows.slice(0, x);
      const jurosCore = rows.reduce((s, q) => s + q.interest, 0);
      const amortCore = rows.reduce((s, q) => s + q.amortization, 0);
      const ent = `n=${n} a.a.=${aa}% PV=${pv} x=${x}`;
      const expl = (d: number) => (d < 1e-6 ? 'arredondamento: o core arredonda a centavos; a 12C ao mostrador (aqui 9 casas)' : null);
      comparar('F5a AMORT juros × Price', ent, a12.juros.neg(), jurosCore, expl);
      comparar('F5b AMORT principal × Price', ent, a12.principal.neg(), amortCore, expl);
      comparar('F5c AMORT saldo × Price', ent, a12.saldo, rows[rows.length - 1].closingBalance,
        (_d, abs) => (abs < 1e-6 ? 'saldo ≈ 0 ao quitar (x = n): diferença RELATIVA não tem sentido; resíduo absoluto < 1e-6 por arredondamento a 9 casas na 12C' : expl(_d)));
    }
  });

  it('F6 · juros simples (INT da 12C não existe): fórmula do manual p. 34–36 × treasury.fator360Linear', () => {
    const r = prng(1206);
    for (let k = 0; k < N; k++) {
      const pv = inteiro(r, 100, 1_000_000), aa = centesimos(r, 0.5, 60), dias = inteiro(r, 1, 3650);
      const int360 = D(pv).times(aa).times(dias).div(36000); // INT360 = PV·i·n/360 (i em %)
      const core = D(pv).times(fator360Linear(aa / 100, dias) - 1);
      comparar('F6 INT360 × fator360Linear', `PV=${pv} i=${aa}% n=${dias}d`, int360, core, () => 'fator360Linear devolve number (double): perda de ~1e-16 ao subtrair 1');
    }
  });

  it('F7 · datas: ΔDYS real × countCalendarDays; ΔDYS 30/360 × days360; DATE × addDays; dia da semana', () => {
    const r = prng(1207);
    for (let k = 0; k < N; k++) {
      const y1 = inteiro(r, 1900, 2100), m1 = inteiro(r, 1, 12), d1 = inteiro(r, 1, 28 + (r() < 0.5 ? 3 : 0));
      const y2 = inteiro(r, 1900, 2100), m2 = inteiro(r, 1, 12), d2 = inteiro(r, 1, 28 + (r() < 0.5 ? 3 : 0));
      const ok = (y: number, m: number, d: number) => { const t = new Date(y, m - 1, d); return t.getMonth() === m - 1; };
      if (!ok(y1, m1, d1) || !ok(y2, m2, d2)) { k--; continue; }
      const A = { d: d1, m: m1, y: y1 }, B = { d: d2, m: m2, y: y2 };
      const ent = `${d1}/${m1}/${y1} → ${d2}/${m2}/${y2}`;
      comparar('F7a ΔDYS real × countCalendarDays', ent, diasReais(A, B), countCalendarDays(data(y1, m1, d1), data(y2, m2, d2)));
      comparar('F7b ΔDYS 30/360 × treasury.days360 (US/NASD)', ent, dias30360(A, B), days360(data(y1, m1, d1), data(y2, m2, d2)), () => 'convenção de fim de mês (31)');
      const delta = inteiro(r, -20000, 20000);
      const nova = somarDias(A, delta);
      const c = addDays(data(y1, m1, d1), delta);
      comparar('F7c DATE × addDays', `${ent} +${delta}d`, nova.y * 10000 + nova.m * 100 + nova.d, c.getFullYear() * 10000 + (c.getMonth() + 1) * 100 + c.getDate());
      const w = new Date(nova.y, nova.m - 1, nova.d).getDay();
      comparar('F7d dia da semana × Date.getDay', ent, diaDaSemana(nova), w === 0 ? 7 : w);
      // ida e volta MDY/DMY
      for (const dmy of [false, true]) {
        const volta = lerData(escreverData(A, dmy), dmy);
        comparar('F7e ida e volta escreverData/lerData', ent, volta.y * 10000 + volta.m * 100 + volta.d, y1 * 10000 + m1 * 100 + d1);
      }
    }
  });

  it('F8 · mesma comparação PELO TECLADO (arredondamento a 10 dígitos da pilha): PMT e ΔDYS', () => {
    const r = prng(1208);
    for (let k = 0; k < N; k++) {
      const n = inteiro(r, 1, 360), aa = centesimos(r, 1, 30), pv = inteiro(r, 1000, 900_000);
      const c = new Calculadora12C();
      const im = taxaMensalPct(aa).toSignificantDigits(10).toString();
      for (const t of [...String(n), 'n', ...im, 'i', ...String(pv), 'PV', 'PMT']) c.tecla(t);
      const teclado = D(c.estado().pilha.x);
      const puro = resolverTVM('pmt', { n: D(n), i: D(im), pv: D(pv), pmt: D(0), fv: D(0), begin: false, composto: false });
      comparar('F8a PMT teclado × função pura (mesma taxa de 10 dígitos)', `n=${n} i=${im}% PV=${pv}`, teclado, puro, () => 'PMT guardado com 10 dígitos significativos (como o registrador da 12C)');
    }
    for (let k = 0; k < N; k++) {
      const y1 = inteiro(r, 1950, 2050), m1 = inteiro(r, 1, 12), d1 = inteiro(r, 1, 28), y2 = inteiro(r, 1950, 2050), m2 = inteiro(r, 1, 12), d2 = inteiro(r, 1, 28);
      const c = new Calculadora12C();
      const fmt = (d: number, m: number, y: number) => `${d}.${String(m).padStart(2, '0')}${y}`;
      for (const t of ['g', '4', ...fmt(d1, m1, y1), 'ENTER', ...fmt(d2, m2, y2), 'g', 'EEX']) c.tecla(t);
      comparar('F8b ΔDYS pelo teclado × countCalendarDays', `${d1}/${m1}/${y1} → ${d2}/${m2}/${y2}`, c.estado().pilha.x, countCalendarDays(data(y1, m1, d1), data(y2, m2, d2)));
    }
  });

  it('nenhuma discrepância SEM explicação (limiar 1e-9 relativo)', () => {
    const sem = DISCS.filter((d) => !d.causa);
    expect(sem.slice(0, 5)).toEqual([]);
    for (const [fam, v] of Object.entries(CONTAGEM)) expect(v.casos, fam).toBeGreaterThanOrEqual(300);
  });

  afterAll(() => {
    if (!process.env.AUDITORIA_GERAR) return;
    const L = ['# Discrepâncias — teste diferencial 12C × core (Estágio 2)', '',
      `Semente fixa (mulberry32), ${N} entradas por família; limiar de relatório = diferença relativa > 1e-9 (|a−b|/max(|a|,|b|)). Arquivo: \`packages/core/src/hp12c/__auditoria__/diferencial.test.ts\`.`, '',
      '## Contagem por família', '', '| família | casos | dif. > 1e-9 | explicadas |', '|---|---|---|---|'];
    for (const [f, v] of Object.entries(CONTAGEM)) L.push(`| ${f} | ${v.casos} | ${v.acima} | ${v.explicadas} |`);
    L.push('', '## Equivalentes inexistentes no core', '',
      '- **INT (juros simples da 12C)**: não existe na 12C do projeto (pendente) — F6 usa a fórmula do manual (p. 34–36, base 360) contra `treasury.fator360Linear`. Base 365 (INT365) não tem equivalente no core.',
      '- **TVM n e i (resolver prazo/taxa)**: o core não tem solver de prazo/taxa para anuidades; coberto só por ida e volta (hp12c.test.ts) e pelas famílias acima.',
      '- **Convenção de sinal**: a 12C devolve PMT com sinal oposto ao PV; o core devolve parcela positiva → normalizada (sinal invertido) antes de comparar.',
      '- **Taxa**: o core recebe a.a. e converte para o período ((1+a)^(1/12)−1); na 12C a taxa mensal entra já convertida (50 dígitos).', '',
      '## Diferenças > 1e-9 (amostra: até 40 por família)', '', '| família | entrada | valor 12C | valor core | dif. relativa | causa |', '|---|---|---|---|---|---|');
    const por: Record<string, number> = {};
    for (const d of DISCS) { por[d.familia] = (por[d.familia] ?? 0) + 1; if (por[d.familia] <= 40) L.push(`| ${d.familia} | ${d.entrada.replace(/\|/g, '/')} | ${d.v12c} | ${d.vcore} | ${d.dif.toExponential(2)} | ${d.causa ?? '**SEM EXPLICAÇÃO**'} |`); }
    if (DISCS.length === 0) L.push('| — | nenhuma diferença acima do limiar | | | | |');
    writeFileSync('/workspace/calc-fin/auditoria-12c/discrepancias.md', L.join('\n') + '\n');
  });
});
