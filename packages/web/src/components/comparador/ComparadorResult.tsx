import React, { useMemo } from 'react';
import { lazy } from 'react';
import { GraficoSeguro } from '@/components/ui/grafico-seguro';
const ComparadorChart = lazy(() => import('./ComparadorGrafico'));
import { CompareResult, CompareScenarioResult } from '@/lib/api';
import { formatCurrency, formatDate, formatDateShort } from '@/lib/utils';
import { SCENARIO_COLORS_EXPORT } from './ComparadorForm';
import { TrendingUp, TrendingDown, Minus, AlertTriangle } from 'lucide-react';
import { fmtPct, fmtFator } from '@/lib/formatacao';

const COLORS = SCENARIO_COLORS_EXPORT;

// ── Tabela de Ranking ──────────────────────────────────────────────────────────

function RankingTable({ result }: { result: CompareResult }) {
  const sorted = useMemo(() => {
    return [...result.scenarios]
      .filter(s => !s.error && s.variationPercent !== undefined)
      .sort((a, b) => (b.variationPercent ?? 0) - (a.variationPercent ?? 0));
  }, [result.scenarios]);

  const errors = result.scenarios.filter(s => s.error);
  const best = sorted[0]?.variationPercent ?? 0;

  return (
    <div className="space-y-3">
      {/* Tabela de resultados */}
      <div className="overflow-x-auto rounded-lg border border-border/60">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-muted/60 text-muted-foreground uppercase tracking-wide text-xs">
              <th className="px-3 py-2 text-left font-semibold">#</th>
              <th className="px-3 py-2 text-left font-semibold">Cenário</th>
              <th className="px-3 py-2 text-right font-semibold">Valor Final</th>
              <th className="px-3 py-2 text-right font-semibold">Variação</th>
              <th className="px-3 py-2 text-right font-semibold">Fator</th>
              <th className="px-3 py-2 text-right font-semibold">vs. Melhor</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((scenario, rank) => {
              const scenarioIdx = result.scenarios.findIndex(s => s.label === scenario.label);
              const color = COLORS[scenarioIdx] ?? COLORS[0];
              const varPct = scenario.variationPercent ?? 0;
              const diff = varPct - best;

              return (
                <tr key={scenario.label} className="border-t border-border/30 hover:bg-muted/20 transition-colors">
                  <td className="px-3 py-2 font-mono text-muted-foreground">{rank + 1}º</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: color }} />
                      <span className="font-medium">{scenario.label}</span>
                      {scenario.hasProjections && (
                        <span className="text-xs px-1 py-0 rounded border border-yellow-500/40 text-yellow-400">premissa</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">
                    {formatCurrency(scenario.finalAmount ?? 0)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    <span className={varPct >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {fmtPct(varPct, 4, { sinal: true })}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-muted-foreground">
                    {fmtFator(scenario.accumulatedFactor ?? 1)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">
                    {rank === 0 ? (
                      <span className="text-emerald-400 flex items-center justify-end gap-1">
                        <TrendingUp className="h-3 w-3" /> melhor
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        {fmtPct(diff)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Cenários com erro */}
      {errors.map(s => (
        <div key={s.label} className="flex items-start gap-2 text-xs text-yellow-400 bg-yellow-500/5 border border-yellow-500/20 rounded-lg px-3 py-2">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span><strong>{s.label}</strong>: {s.error}</span>
        </div>
      ))}
    </div>
  );
}

// ── Cards de Destaque ──────────────────────────────────────────────────────────

function HighlightCards({ result }: { result: CompareResult }) {
  const success = result.scenarios.filter(s => !s.error && s.variationPercent !== undefined);
  if (!success.length) return null;

  const sorted = [...success].sort((a, b) => (b.variationPercent ?? 0) - (a.variationPercent ?? 0));
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const spread = (best.variationPercent ?? 0) - (worst.variationPercent ?? 0);

  const bestIdx = result.scenarios.findIndex(s => s.label === best.label);
  const worstIdx = result.scenarios.findIndex(s => s.label === worst.label);

  return (
    <div className="grid grid-cols-3 gap-3">
      {[
        {
          label: 'Melhor Cenário',
          value: best.label,
          sub: fmtPct(best.variationPercent ?? 0, 2, { sinal: true }),
          color: COLORS[bestIdx] ?? COLORS[0],
          icon: TrendingUp,
          positive: true,
        },
        {
          label: 'Pior Cenário',
          value: worst.label,
          sub: fmtPct(worst.variationPercent ?? 0, 2, { sinal: true }),
          color: COLORS[worstIdx] ?? COLORS[0],
          icon: sorted.length > 1 ? TrendingDown : Minus,
          positive: (worst.variationPercent ?? 0) >= 0,
        },
        {
          label: 'Spread Máx.',
          value: fmtPct(spread),
          sub: `${formatCurrency(result.initialAmount * spread / 100)} de diferença`,
          color: '#8a989c',
          icon: Minus,
          positive: true,
        },
      ].map(({ label, value, sub, color, icon: Icon, positive }) => (
        <div key={label} className="rounded-lg border border-border/50 p-3 bg-card/50">
          <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-1">{label}</div>
          <div className="font-semibold text-sm [overflow-wrap:anywhere]" style={{ color }}>{value}</div>
          <div className={`text-xs font-mono mt-0.5 ${positive ? 'text-emerald-400' : 'text-red-400'}`}>{sub}</div>
        </div>
      ))}
    </div>
  );
}

// ── Componente Principal ──────────────────────────────────────────────────────

interface ComparadorResultProps {
  result: CompareResult;
}

export function ComparadorResult({ result }: ComparadorResultProps) {
  const hasSuccess = result.scenarios.some(s => !s.error);
  if (!hasSuccess) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-erro">
        Nenhum cenário retornou resultado. Verifique os parâmetros e tente novamente.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <HighlightCards result={result} />
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
          Variação Acumulada (%)
        </p>
        <GraficoSeguro><ComparadorChart result={result} /></GraficoSeguro>
      </div>
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
          Ranking de Retorno
        </p>
        <RankingTable result={result} />
      </div>
    </div>
  );
}
