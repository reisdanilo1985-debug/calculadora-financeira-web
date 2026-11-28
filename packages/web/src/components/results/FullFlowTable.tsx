import React, { useMemo } from 'react';
import { FullFlowResult } from '@/lib/api';
import { formatDate, formatCurrency } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { montarCronograma } from '@/lib/cronograma';

interface FullFlowTableProps {
  result: FullFlowResult;
}

export function FullFlowTable({ result }: FullFlowTableProps) {
  const SYSTEM_LABELS: Record<string, string> = {
    SAC: 'SAC — Amortização Constante',
    PRICE: 'Price — Parcela Fixa',
    BULLET: 'Bullet — Pagamento Final',
  };

  // Cronograma em centavos: a última parcela absorve a diferença (docs/regra-arredondamento.md)
  const cron = useMemo(() => montarCronograma(result), [result]);

  return (
    <div className="space-y-4">
      {/* Summary row */}
      <div className="grid grid-cols-1 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] gap-3">
        {[
          { label: 'Total Pago', value: formatCurrency(cron.totalPago) },
          { label: 'Total Juros', value: formatCurrency(cron.totalJuros) },
          { label: 'Total Amortizado', value: formatCurrency(cron.totalAmortizado) },
          { label: 'Sistema', value: SYSTEM_LABELS[result.amortizationSystem] ?? result.amortizationSystem },
        ].map(({ label, value }) => (
          <div key={label} data-kpi className="rounded-lg border p-3 bg-card/50 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground mb-1">{label}</div>
            <div className="text-sm font-semibold font-mono tabular-nums [overflow-wrap:anywhere]">{value}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div data-scroll-x tabIndex={0} role="region" aria-label="Cronograma de amortização (role para o lado)" className="overflow-x-auto rounded-lg border border-border/60">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-muted/60 text-muted-foreground uppercase tracking-wide text-[10px]">
              <th className="px-3 py-2 text-left font-semibold">#</th>
              <th className="px-3 py-2 text-left font-semibold">Data</th>
              <th className="px-3 py-2 text-right font-semibold">Saldo Devedor</th>
              <th className="px-3 py-2 text-right font-semibold">Juros</th>
              <th className="px-3 py-2 text-right font-semibold">Amortização</th>
              <th className="px-3 py-2 text-right font-semibold">Parcela</th>
              <th className="px-3 py-2 text-right font-semibold">Saldo Final</th>
            </tr>
          </thead>
          <tbody>
            {cron.linhas.map((row) => (
              <tr
                key={row.numero}
                className={`border-t border-border/30 transition-colors hover:bg-muted/20 ${
                  row.carencia ? 'bg-projected/5 text-projected/80' : ''
                }`}
              >
                <td className="px-3 py-1.5 font-mono text-muted-foreground">{row.numero}</td>
                <td className="px-3 py-1.5 font-mono">
                  <div className="flex items-center gap-1.5">
                    {formatDate(new Date(row.data))}
                    {row.carencia && (
                      <Badge variant="projected" className="text-[9px] px-1 py-0">carência</Badge>
                    )}
                  </div>
                </td>
                <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(row.saldoInicial)}</td>
                <td className="px-3 py-1.5 text-right font-mono text-orange-400/80">{formatCurrency(row.juros)}</td>
                <td className="px-3 py-1.5 text-right font-mono text-emerald-400/80">{formatCurrency(row.amortizacao)}</td>
                <td className="px-3 py-1.5 text-right font-mono font-semibold">{formatCurrency(row.parcela)}</td>
                <td className="px-3 py-1.5 text-right font-mono">{formatCurrency(row.saldoFinal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
