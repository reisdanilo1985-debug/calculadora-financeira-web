import React, { useMemo } from 'react';
import { TrendingUp, Calendar, DollarSign, Percent, AlertTriangle, WifiOff, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Contador } from '@/components/ui/contador';
import { Panel, Readout, ReadoutStrip } from '@/components/ui/instrumento';
import { LinhaAcoes } from '@/components/ui/linha-acoes';
import { montarCronograma } from '@/lib/cronograma';
import { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { descreverIndice, textoCopiar } from '@/lib/entradaResumo';
import { CopiarResultado } from '@/components/results/CopiarResultado';
import {
  formatCurrency, formatFactor, formatDate,
  INDEX_LABELS, BASIS_LABELS,
} from '@/lib/utils';
import { fmtNum, fmtPct, fmtTaxa, fmtTaxaNum, fmtFator, fmtAnos, fmtQtd } from '@/lib/formatacao';

interface ResultsSummaryProps {
  result: CalculationResult;
  /** Entradas do cálculo: percentual, spread e taxa digitada não voltam no resultado. */
  snapshot?: FormSnapshot;
}

const THESIS_LABELS: Record<string, string> = {
  CORRECAO_SIMPLES: 'Correção Simples',
  VALOR_PRESENTE: 'Valor Presente',
  CORRECAO_COM_CARENCIA: 'Correção c/ Carência',
  FLUXO_COMPLETO: 'Fluxo Completo',
  CORRECAO_COM_JUROS: 'Correção c/ Juros',
};

const THESIS_COLORS: Record<string, string> = {
  CORRECAO_SIMPLES: '',
  VALOR_PRESENTE: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
  CORRECAO_COM_CARENCIA: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
  FLUXO_COMPLETO: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  CORRECAO_COM_JUROS: '',
};

/**
 * Tamanho do valor pelo comprimento do texto (sem truncar): valores longos reduzem
 * a fonte e, no limite, quebram em outra linha (`overflow-wrap:anywhere`). Nunca "…".
 */
function tamanhoValor(value: string, size: 'normal' | 'large' | 'small'): string {
  // O KPI principal ('large') ocupa a linha inteira no celular (`.kpi-heroi`): nunca fica menor que um secundário
  // (célula de meia largura: ≈0,6 em por caractere; em 4 colunas, ≥ 820 px, reduz um degrau)
  const n = value.length;
  if (size === 'large') return n >= 16 ? 'text-xl' : 'text-2xl min-[820px]:text-xl';
  if (n >= 12) return 'text-base';
  if (n >= 10) return 'text-lg';
  return size === 'small' ? 'text-lg' : 'text-xl';
}

export function StatCard({
  label, value, sub, size = 'normal', valueColor,
}: {
  icon?: React.ElementType; label: string; value: string;
  sub?: string; size?: 'normal' | 'large' | 'small'; valueColor?: string;
}) {
  // Célula de leitura da faixa de KPIs: rótulo caixa-alta + valor mono; o destaque ('large') vai em âmbar
  const cor = size === 'large' ? 'text-primary' : valueColor || 'text-foreground';
  return (
    <div data-kpi className={`grid content-start gap-2 min-w-0${size === 'large' ? ' kpi-heroi' : ''}`}>
      <span className="lbl">{label}</span>
      <div data-valor className={`num ${tamanhoValor(value, size)} font-medium leading-tight ${cor} [overflow-wrap:anywhere]`}>{size === 'large' ? <Contador texto={value} /> : value}</div>
      {sub && <div className="tag [overflow-wrap:anywhere]">{sub}</div>}
    </div>
  );
}

const PERIODICITY_LABELS: Record<string, string> = {
  ANNUAL: 'anual', SEMIANNUAL: 'semestral', QUARTERLY: 'trimestral', MONTHLY: 'mensal',
};



function DCFSummary({ result }: { result: CalculationResult }) {
  const dcf = result.dcfResult!;
  const tv = dcf.terminalValue;
  const temSaida = dcf.flows.some(f => f.nominalAmount < 0);
  const nFluxos = fmtQtd(dcf.flows.length, 'fluxo');
  const duration = dcf.macaulayDuration != null ? fmtAnos(dcf.macaulayDuration) : null;
  const taxa = `${fmtTaxa(dcf.discountRate)} a.a.`;
  // VPL abaixo de meio centavo e TIR a menos de 0,000001 p.p. da taxa: empate
  const vplZero = Math.abs(dcf.totalPV) < 0.005;
  const tirVsTaxa = dcf.irr == null ? 0 : Math.abs(dcf.irr - dcf.discountRate) < 1e-6 ? 0 : Math.sign(dcf.irr - dcf.discountRate);
  // Com saídas, a participação no VP (VPL) distorce: some da tabela
  const contrib = (pct: number) => (temSaida ? '—' : fmtPct(pct, 1));

  return (
    <>
      <div className="faixa-kpi vidro-heroi">
        <StatCard
          icon={TrendingUp}
          label={temSaida ? 'VPL' : 'Valor Presente Total'}
          value={formatCurrency(dcf.totalPV)}
          sub={tv ? `Fluxos ${formatCurrency(dcf.explicitPV)} + perpetuidade` : `Taxa: ${taxa}`}
          size="large"
        />
        <StatCard icon={DollarSign} label="Valor Nominal Total" value={formatCurrency(dcf.totalNominal)} sub={nFluxos} size="small" />
        {dcf.irr != null ? (
          <StatCard
            icon={Percent}
            label="TIR"
            value={`${fmtTaxa(dcf.irr)} a.a.`}
            sub={`${fmtTaxa(dcf.irrMonthly ?? 0)} a.m. · taxa ${taxa}`}
            valueColor={tirVsTaxa > 0 ? 'text-emerald-400' : tirVsTaxa < 0 ? 'text-red-400' : undefined}
          />
        ) : temSaida ? (
          <StatCard icon={Percent} label="TIR" value="—" sub="sem TIR na faixa pesquisada" />
        ) : tv ? (
          <StatCard icon={Clock} label="Duration (Macaulay)" value={duration ?? '—'} sub="inclui a perpetuidade" />
        ) : (
          <StatCard
            icon={Percent}
            label="Desconto Total"
            value={`-${fmtPct((1 - dcf.totalPV / dcf.totalNominal) * 100)}`}
            sub={`Taxa: ${taxa}`}
            valueColor="text-orange-400"
          />
        )}
        {tv ? (
          <StatCard
            icon={TrendingUp}
            label="Valor Terminal (VP)"
            value={formatCurrency(tv.pv)}
            sub={temSaida
              ? `base ${formatCurrency(tv.baseCashFlow)} · g ${fmtTaxa(tv.growthRate)} a.a.`
              : `${fmtPct(tv.contributionPercent, 1)} do VP · g ${fmtTaxa(tv.growthRate)} a.a.`}
          />
        ) : (
          <StatCard
            icon={Clock}
            label="Duration (Macaulay)"
            value={duration ?? '—'}
            sub={duration ? nFluxos : 'não definida com VP negativo'}
          />
        )}
      </div>

      {(dcf.irrWarning || temSaida) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 mt-3">
          {temSaida && (
            <span className={`text-xs ${vplZero ? 'text-muted-foreground' : dcf.totalPV > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {vplZero
                ? `VPL zero a ${taxa}: o fluxo rende exatamente a taxa de desconto.`
                : dcf.totalPV > 0
                ? `VPL positivo a ${taxa}: o fluxo cria valor.`
                : `VPL negativo a ${taxa}: o fluxo destrói valor.`}
            </span>
          )}
          {dcf.irrWarning && (
            <span className="flex items-center gap-1 text-xs text-projected/80">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              {dcf.irrWarning}
              {dcf.irrs && dcf.irrs.length > 1 && ` (${dcf.irrs.map(x => fmtTaxa(x)).join(' · ')})`}
            </span>
          )}
        </div>
      )}
      {/* DCF flows mini-table */}
      <div data-scroll-x tabIndex={0} role="region" aria-label="Fluxos descontados (role para o lado)" className="rounded-lg border border-white/5 overflow-x-auto glass-panel mt-4">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-white/5 text-muted-foreground text-xs uppercase tracking-wide border-b border-white/5">
              <th className="px-3 py-2 text-left">Data</th>
              <th className="px-3 py-2 text-right">Nominal</th>
              <th className="px-3 py-2 text-right">Fator Desc.</th>
              <th className="px-3 py-2 text-right">Valor Presente</th>
              <th className="px-3 py-2 text-right">Contrib. %</th>
            </tr>
          </thead>
          <tbody>
            {dcf.flows.map((f, i) => (
              <tr key={i} className="border-t border-white/5 hover:bg-white/5 transition-colors">
                <td className="px-3 py-1.5 font-mono">{formatDate(new Date(f.date))}</td>
                <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(f.nominalAmount)}</td>
                <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{fmtFator(f.discountFactor)}</td>
                <td className="px-3 py-1.5 text-right font-mono font-semibold text-primary">{formatCurrency(f.pv)}</td>
                <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{contrib(f.contributionPercent)}</td>
              </tr>
            ))}
            {tv && (
              <tr className="border-t border-white/5 hover:bg-white/5 transition-colors">
                <td className="px-3 py-1.5">
                  <span className="font-mono">{formatDate(new Date(tv.date))}</span>
                  <span className="block text-xs text-muted-foreground">
                    Perpetuidade {PERIODICITY_LABELS[tv.periodicity] ?? ''} · base {formatCurrency(tv.baseCashFlow)} · g {fmtTaxa(tv.growthRate)} a.a.
                  </span>
                </td>
                <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(tv.nominalValue)}</td>
                <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{fmtFator(tv.discountFactor)}</td>
                <td className="px-3 py-1.5 text-right font-mono font-semibold text-primary">{formatCurrency(tv.pv)}</td>
                <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{contrib(tv.contributionPercent)}</td>
              </tr>
            )}
            <tr className="border-t-2 border-white/10 bg-white/5 font-semibold">
              <td className="px-3 py-2">Total</td>
              <td className="px-3 py-2 text-right font-mono">{formatCurrency(dcf.totalNominal)}</td>
              <td></td>
              <td className="px-3 py-2 text-right font-mono text-primary animate-pulse-glow rounded">{formatCurrency(dcf.totalPV)}</td>
              <td className="px-3 py-2 text-right font-mono">{temSaida ? '—' : '100,00%'}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}

const SYSTEM_NAMES: Record<string, string> = { SAC: 'SAC', PRICE: 'Price', BULLET: 'Bullet' };

/** Leitura da comparação: o sistema escolhido frente aos outros dois (sem certo/errado) */
function leituraComparacao(ff: NonNullable<CalculationResult['fullFlowResult']>): string | null {
  const comp = ff.comparison;
  const sac = comp?.find(c => c.system === 'SAC');
  const price = comp?.find(c => c.system === 'PRICE');
  if (!sac || !price) return null;
  const jurosAMais = price.totalInterest - sac.totalInterest;
  const alivio = sac.firstPayment - price.firstPayment;
  return `Mesma taxa e prazo: Price paga ${formatCurrency(jurosAMais)} a mais de juros que SAC; em troca, a 1ª parcela é ${formatCurrency(alivio)} menor.`;
}

function FluxoCompletoSummary({ result }: { result: CalculationResult }) {
  const ff = result.fullFlowResult!;
  // valores exibidos = cronograma em centavos (última parcela absorve a diferença)
  const cron = useMemo(() => montarCronograma(ff), [ff]);
  const periodo = ff.periodicity && ff.periodicity !== 'MONTHLY'
    ? ` · ${PERIODICITY_LABELS[ff.periodicity]} (${fmtTaxa(ff.periodRate ?? 0)} ao período)`
    : '';
  const escolhidoMotor = ff.comparison?.find(c => c.system === ff.amortizationSystem);
  const escolhido = escolhidoMotor && {
    ...escolhidoMotor,
    firstPayment: cron.primeiraParcela,
    lastPayment: cron.ultimaParcela,
    totalInterest: cron.totalJuros,
    totalPayments: cron.totalPago,
  };
  const leitura = leituraComparacao(ff);
  return (
    <>
      <div className="faixa-kpi vidro-heroi">
        <StatCard icon={TrendingUp} label="Total Pago" value={formatCurrency(cron.totalPago)} size="large" />
        <StatCard icon={DollarSign} label="Principal" value={formatCurrency(cron.principal)} size="small" />
        <StatCard
          icon={Percent}
          label="Total Juros"
          value={formatCurrency(cron.totalJuros)}
          sub={`${fmtTaxa(ff.annualRate)} a.a. | ${ff.amortizationSystem}${periodo}`}
        />
        <StatCard
          icon={Calendar}
          label="Total Amortizado"
          value={formatCurrency(cron.totalAmortizado)}
          sub={fmtQtd(cron.linhas.length, 'parcela')}
        />
      </div>

      {ff.comparison && escolhido && (
        <div className="rounded-lg border border-white/5 overflow-hidden glass-panel mt-4">
          <div className="px-3 py-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground border-b border-white/5">
            Comparação entre sistemas (mesmo principal, taxa, prazo e carência)
          </div>
          <div data-scroll-x tabIndex={0} role="region" aria-label="Comparação entre sistemas (role para o lado)" className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-white/5 text-muted-foreground text-xs uppercase tracking-wide border-b border-white/5">
                  <th className="px-3 py-2 text-left">Sistema</th>
                  <th className="px-3 py-2 text-right">1ª parcela</th>
                  <th className="px-3 py-2 text-right">Última parcela</th>
                  <th className="px-3 py-2 text-right">Total de juros</th>
                  <th className="px-3 py-2 text-right">Total pago</th>
                  <th className="px-3 py-2 text-right">Juros vs. {SYSTEM_NAMES[ff.amortizationSystem]}</th>
                </tr>
              </thead>
              <tbody>
                {ff.comparison.map(cm => {
                  const atual = cm.system === ff.amortizationSystem;
                  const c = atual && escolhido ? escolhido : cm;
                  const dif = c.totalInterest - escolhido.totalInterest;
                  return (
                    <tr key={c.system} className={`border-t border-white/5 ${atual ? 'bg-primary/5 font-semibold' : 'hover:bg-white/5'} transition-colors`}>
                      <td className="px-3 py-1.5">
                        {SYSTEM_NAMES[c.system]}
                        {atual && <span className="ml-1.5 text-xs font-normal text-primary">escolhido</span>}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(c.firstPayment)}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(c.lastPayment)}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-orange-400">{formatCurrency(c.totalInterest)}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(c.totalPayments)}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">
                        {atual ? '—' : `${dif >= 0 ? '+' : '−'}${formatCurrency(Math.abs(dif))}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {leitura && <p className="px-3 py-2 text-xs text-muted-foreground border-t border-white/5">{leitura}</p>}
        </div>
      )}
    </>
  );
}

export function ResultsSummary({ result, snapshot }: ResultsSummaryProps) {
  const thesis = result.thesisType ?? 'CORRECAO_SIMPLES';
  const isT2 = thesis === 'VALOR_PRESENTE';
  const isT4 = thesis === 'FLUXO_COMPLETO';

  // Standard summary for T1/T3/T5
  // Ganho = o que sobrou + o que já foi devolvido (amortizações) − o que entrou (montante + aportes)
  const totalContributed = result.totalContributed ?? 0;
  const gain = result.finalAmount + result.totalAmortized - result.initialAmount - totalContributed;
  const isPositive = result.variationPercent >= 0;
  const variationColor = isPositive ? 'text-emerald-400' : 'text-red-400';
  const gainColor = gain >= 0 ? 'text-emerald-400' : 'text-red-400';

  const thesisColor = THESIS_COLORS[thesis] ?? '';

  return (
    <div className="space-y-3 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {thesis !== 'CORRECAO_SIMPLES' && (
            <Badge className={`border ${thesisColor || 'bg-secondary text-secondary-foreground border-border'}`}>
              {THESIS_LABELS[thesis] ?? thesis}
            </Badge>
          )}
          {!isT2 && !isT4 && (
            <>
              <Badge variant="secondary">{INDEX_LABELS[result.indexType] || result.indexType}</Badge>
              <Badge variant="outline">{BASIS_LABELS[result.dayCountBasis]}</Badge>
            </>
          )}
          {result.hasProjections && (
            <Badge variant="projected" className="gap-1">
              <AlertTriangle className="h-3 w-3" />
              Contém Premissas
            </Badge>
          )}
          {result.gracePeriodInfo && (
            <Badge className="bg-orange-500/15 text-orange-400 border border-orange-500/30 gap-1">
              <Clock className="h-3 w-3" />
              Carência Tipo {result.gracePeriodInfo.type}
            </Badge>
          )}
        </div>
        <div className="text-xs text-muted-foreground">
          {formatDate(new Date(result.startDate))} → {formatDate(new Date(result.endDate))}
        </div>
      </div>

      {/* Thesis-specific summary */}
      {isT2 && result.dcfResult ? (
        <DCFSummary result={result} />
      ) : isT4 && result.fullFlowResult ? (
        <FluxoCompletoSummary result={result} />
      ) : (
        /* Standard T1/T3/T5 */
        <div className="space-y-4">
          {/* Valor-herói (mockup 01) + KPIs em faixa */}
          <Panel reg as="section" aria-label="Resultado" className="vidro-heroi grid gap-4 p-5">
            <Readout
              tamanho="heroi"
              rotulo={`Valor corrigido em ${formatDate(new Date(result.endDate))}`}
              prefixo={result.currency === 'USD' ? 'USD' : 'R$'}
              valor={<><Contador texto={fmtNum(result.finalAmount)} /><span className="cursor-bloco" aria-hidden="true" /></>}
              data-testid="valor-heroi"
            />
            <LinhaAcoes
              titulo={
                <p data-testid="resumo-entrada" className="text-sm text-muted-foreground">
                  <span className="num text-foreground">{formatCurrency(result.initialAmount, result.currency)}</span> por{' '}
                  <span className="text-foreground">{descreverIndice(result, snapshot)}</span>, de {formatDate(new Date(result.startDate))} a {formatDate(new Date(result.endDate))}
                </p>
              }
              acoes={<CopiarResultado texto={textoCopiar(result, snapshot)} />}
            />
            <ReadoutStrip>
              <Readout rotulo="Fator acum." valor={formatFactor(result.accumulatedFactor)} />
              <Readout rotulo="Correção" tom={isPositive ? 'alta' : 'queda'} valor={fmtPct(result.variationPercent, 4, { sinal: true })} />
              <Readout
                rotulo="Linhas da memória"
                valor={String(result.memoryRows.length)}
              />
              <Readout rotulo="Principal" valor={fmtNum(result.initialAmount)} />
            </ReadoutStrip>
          </Panel>

          <div className="faixa-kpi">
            <StatCard
              icon={Calendar}
              label={result.totalAmortized > 0 ? 'Ganho / Amortizado' : 'Ganho Bruto'}
              value={formatCurrency(gain, result.currency)}
              sub={result.totalAmortized > 0 || totalContributed > 0
                ? [
                    result.totalAmortized > 0 ? `Amortizado: ${formatCurrency(result.totalAmortized, result.currency)}` : '',
                    totalContributed > 0 ? `Aportado: ${formatCurrency(totalContributed, result.currency)}` : '',
                  ].filter(Boolean).join(' · ')
                : undefined}
              valueColor={gainColor}
            />
            <StatCard
              icon={TrendingUp}
              label="Indexador"
              value={INDEX_LABELS[result.indexType] || result.indexType}
              sub={BASIS_LABELS[result.dayCountBasis]}
              size="small"
            />
          </div>
        </div>
      )}

      {/* Grace period info */}
      {result.gracePeriodInfo && (
        <div className="space-y-2 px-1 text-xs text-orange-400">
          {result.gracePeriodInfo.deferredInterest > 0 && (
            <div role="note" className="flex items-start gap-2 rounded-lg border border-orange-500/30 bg-orange-500/10 p-3 text-sm">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                O valor corrigido não inclui <strong>{formatCurrency(result.gracePeriodInfo.deferredInterest, result.currency)}</strong> de juros diferidos na carência. Eles ficam à parte e não rendem.
              </span>
            </div>
          )}
          {result.gracePeriodInfo.interestPayments > 0 && (
            <span>Juros pagos na carência: <strong>{formatCurrency(result.gracePeriodInfo.interestPayments, result.currency)}</strong></span>
          )}
        </div>
      )}

      {/* Status messages */}
      {(result.hasProjections || result.warning) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1">
          {result.hasProjections && result.projectionStartDate && (
            <span className="flex items-center gap-1 text-xs text-projected/70">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              Dados reais até <strong>{formatDate(new Date(result.projectionStartDate))}</strong>
              &nbsp;— período seguinte usa premissas
            </span>
          )}
          {result.warning && (
            <span className="flex items-center gap-1 text-xs text-erro">
              <WifiOff className="h-3 w-3 shrink-0" />
              {result.warning}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
