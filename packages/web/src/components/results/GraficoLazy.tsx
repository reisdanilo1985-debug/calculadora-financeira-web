import { Component, Suspense, lazy, type ReactNode } from 'react';
import type { CalculationResult } from '@/lib/api';

// recharts (~370 kB) fica fora do precache do SW: offline sem o chunk em cache, só o gráfico some.
const EvolutionChart = lazy(() => import('@/components/results/EvolutionChart').then(m => ({ default: m.EvolutionChart })));

class GraficoErro extends Component<{ children: ReactNode }, { falhou: boolean }> {
  state = { falhou: false };
  static getDerivedStateFromError() {
    return { falhou: true };
  }
  render() {
    if (this.state.falhou) {
      return (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          Gráfico indisponível sem conexão. A tabela e os totais abaixo continuam corretos.
        </p>
      );
    }
    return this.props.children;
  }
}

/** Gráfico de evolução carregado sob demanda, com falha isolada (não derruba o resultado). */
export function GraficoLazy({ result }: { result: CalculationResult }) {
  return (
    <GraficoErro>
      <Suspense fallback={<div role="status" aria-label="Carregando gráfico" className="h-64 animate-pulse rounded bg-muted" />}>
        <EvolutionChart result={result} />
      </Suspense>
    </GraficoErro>
  );
}
