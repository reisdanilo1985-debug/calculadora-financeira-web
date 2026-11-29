import React, { useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ReferenceLine,
} from 'recharts';
import { CompareResult } from '@/lib/api';
import { formatCurrency, formatDate, formatDateShort } from '@/lib/utils';
import { SCENARIO_COLORS_EXPORT } from './ComparadorForm';
import { fmtPct } from '@/lib/formatacao';

const COLORS = SCENARIO_COLORS_EXPORT;

// ── Tooltip Customizado ────────────────────────────────────────────────────────

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-lg p-3 shadow-lg text-xs space-y-1 min-w-[160px]">
      <p className="text-muted-foreground font-medium mb-1.5">
        {formatDate(new Date(label))}
      </p>
      {payload.map((entry: any) => (
        <div key={entry.dataKey} className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            <div className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
            <span className="text-muted-foreground truncate max-w-[100px]">{entry.name}</span>
          </div>
          <span className="font-mono font-semibold" style={{ color: entry.color }}>
            {fmtPct(entry.value as number, 2, { sinal: true })}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Gráfico Multi-linha ────────────────────────────────────────────────────────

export default function ComparadorChart({ result }: { result: CompareResult }) {
  const successScenarios = result.scenarios.filter(s => !s.error && s.points?.length);

  // Mescla os pontos por data: { t (ms UTC da data civil), [sN]: variationPct }.
  // A API envia 0% na data inicial, o acumulado no dia 1 de cada mês e o valor final
  // do ranking na data final; o eixo é temporal para o espaçamento seguir as datas.
  const chartData = useMemo(() => {
    type ChartRow = { t: number; [key: string]: number };
    const porData = new Map<string, ChartRow>();
    const linha = (date: string) => {
      if (!porData.has(date)) porData.set(date, { t: Date.parse(`${date.slice(0, 10)}T00:00:00Z`) });
      return porData.get(date)!;
    };

    successScenarios.forEach((scenario, idx) => {
      const inicio = result.startDate.slice(0, 10);
      const primeiro = scenario.points?.[0]?.date;
      if (!primeiro || primeiro > inicio) linha(inicio)[`s${idx}`] = 0;
      scenario.points?.forEach(pt => {
        linha(pt.date)[`s${idx}`] = pt.variationPct;
      });
      // A linha termina no número do ranking, na data final (vale também para respostas antigas da API)
      if (scenario.variationPercent !== undefined) linha(result.endDate.slice(0, 10))[`s${idx}`] = scenario.variationPercent;
    });

    return Array.from(porData.values()).sort((a, b) => a.t - b.t);
  }, [result]);

  // Ticks no dia 1 de cada mês (até ~12 em períodos longos)
  const ticks = useMemo(() => {
    const inicioDeMes = chartData.map(d => d.t).filter(t => new Date(t).getUTCDate() === 1);
    if (inicioDeMes.length <= 13) return inicioDeMes;
    const step = Math.ceil(inicioDeMes.length / 12);
    return inicioDeMes.filter((_, i) => i % step === 0);
  }, [chartData]);

  if (!chartData.length) return null;

  const formatYAxis = (v: number) => fmtPct(v, 1, { sinal: true });

  return (
    <div className="w-full h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 16, bottom: 0, left: 12 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.15} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            ticks={ticks}
            tickFormatter={v => formatDateShort(new Date(v))}
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
            axisLine={{ stroke: 'hsl(var(--border))' }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatYAxis}
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
            axisLine={{ stroke: 'hsl(var(--border))' }}
            tickLine={false}
            width={64}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            formatter={(value) => <span className="text-xs text-muted-foreground">{value}</span>}
          />
          <ReferenceLine y={0} stroke="hsl(var(--border))" strokeOpacity={0.5} />

          {successScenarios.map((scenario, idx) => (
            <Line
              key={idx}
              type="monotone"
              dataKey={`s${idx}`}
              name={scenario.label}
              stroke={COLORS[idx]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: COLORS[idx] }}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}


