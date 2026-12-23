import React from 'react';
import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ResultsSummary } from '@/components/results/ResultsSummary';
import { ConferirBacen } from '@/components/results/ConferirBacen';
import { GraficoLazy } from '@/components/results/GraficoLazy';
import { MemoryTable } from '@/components/results/MemoryTable';
import { LinhaAcoes } from '@/components/ui/linha-acoes';
import { ExportButtons } from '@/components/results/ExportButtons';
import { FullFlowTable } from '@/components/results/FullFlowTable';
import { Panel } from '@/components/ui/instrumento';
import { linhasMemorial } from '@/lib/memorial';
import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';

/** Resultado da calculadora (resumo, gráfico, memória/cronograma). O gráfico (recharts) é um chunk à parte, fora do precache. */
export default function CalculatorResultados({ result, calculadoEm, snapshot, acoes, obsoleto = false }: {
  result: CalculationResult;
  /** Hora em que o cálculo foi feito (memorial). */
  calculadoEm?: Date;
  /** Entradas do cálculo: vão para "Parâmetros" no relatório exportado. */
  snapshot?: FormSnapshot;
  /** Botões extras do resultado (compartilhar). */
  acoes?: React.ReactNode;
  /** Entradas mudaram depois deste cálculo: exportar fica desativado. */
  obsoleto?: boolean;
}) {
  const quando = React.useMemo(() => calculadoEm ?? new Date(), [calculadoEm]);
  return (
    <>
      <ResultsSummary result={result} snapshot={snapshot} />
      <ConferirBacen result={result} snapshot={snapshot} />
      {acoes}
      <Panel titulo="Memorial auditável" data-memorial>
        <dl className="memorial num">
          {linhasMemorial(result, quando, snapshot).map(l => (
            <div key={l.rotulo}><dt>{l.rotulo}</dt><dd>{l.valor}</dd></div>
          ))}
        </dl>
      </Panel>
      <Card>
        <CardHeader className="p-4 pb-3 border-b">
          <CardTitle className="lbl flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            Evolução do Saldo
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <GraficoLazy result={result} />
        </CardContent>
      </Card>

      {result.thesisType === 'FLUXO_COMPLETO' && result.fullFlowResult ? (
        <Card>
          <CardHeader className="p-4 pb-3 border-b">
            <LinhaAcoes titulo={<CardTitle className="lbl">Cronograma de Amortização</CardTitle>} acoes={!obsoleto && <ExportButtons result={result} snapshot={snapshot} calculadoEm={quando} />} />
          </CardHeader>
          <CardContent className="p-4 pt-3">
            <FullFlowTable result={result.fullFlowResult} />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="p-4 pb-3 border-b">
            <LinhaAcoes titulo={<CardTitle className="lbl">Memória de Cálculo</CardTitle>} acoes={!obsoleto && <ExportButtons result={result} snapshot={snapshot} calculadoEm={quando} />} />
          </CardHeader>
          <CardContent className="p-4 pt-3">
            <MemoryTable rows={result.memoryRows} indexType={result.indexType} currency={result.currency} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
