import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResultsSummary } from '@/components/results/ResultsSummary';
import { GraficoLazy } from '@/components/results/GraficoLazy';
import { MemoryTable } from '@/components/results/MemoryTable';
import { ExportButtons } from '@/components/results/ExportButtons';
import { FullFlowTable } from '@/components/results/FullFlowTable';
import type { CalculationResult } from '@/lib/api';

/** Resultado da calculadora (resumo, gráfico, memória/cronograma). O gráfico (recharts) é um chunk à parte, fora do precache. */
export default function CalculatorResultados({ result }: { result: CalculationResult }) {
  return (
    <>
      <ResultsSummary result={result} />
      <Card className="glass-card">
        <CardHeader className="pb-3 border-b border-white/5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground tracking-wide">
            <BarChart3 className="h-4 w-4 text-primary" />
            Evolução do Saldo
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <GraficoLazy result={result} />
        </CardContent>
      </Card>

      {result.thesisType === 'FLUXO_COMPLETO' && result.fullFlowResult ? (
        <Card className="glass-card">
          <CardHeader className="pb-3 border-b border-white/5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground">Cronograma de Amortização</CardTitle>
              <ExportButtons result={result} />
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            <FullFlowTable result={result.fullFlowResult} />
          </CardContent>
        </Card>
      ) : (
        <Card className="glass-card">
          <CardHeader className="pb-3 border-b border-white/5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground">Memória de Cálculo</CardTitle>
              <ExportButtons result={result} />
            </div>
          </CardHeader>
          <CardContent className="pt-3">
            <MemoryTable rows={result.memoryRows} indexType={result.indexType} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
