import { BadgeCheck } from 'lucide-react';
import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { comoConferirNoBacen } from '@/lib/entradaResumo';

/** Selo dos cálculos que a Calculadora do Cidadão também faz, com o que digitar lá. */
export function ConferirBacen({ result, snapshot }: { result: CalculationResult; snapshot?: FormSnapshot }) {
  const como = comoConferirNoBacen(result, snapshot);
  if (!como) return null;
  return (
    <div data-testid="confere-bacen" className="painel flex items-start gap-2.5 p-3 text-sm">
      <BadgeCheck aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-400" />
      <p className="min-w-0 text-muted-foreground">
        <strong className="font-medium text-foreground">Mesma conta da Calculadora do Cidadão, do Bacen.</strong>{' '}
        Para conferir lá: {como}
      </p>
    </div>
  );
}
