import type { FormSnapshot } from '@/lib/snapshot';
import { lazy, type ComponentType, type ReactNode } from 'react';
import type { CalculationResult } from '@/lib/api';

type Modulo = typeof import('@/components/results/CalculatorResultados');

/** Chunk do resultado da calculadora: carregado junto com a requisição, para o resultado já nascer pronto. */
let carregado: Modulo | null = null;
const carregar = () => import('@/components/results/CalculatorResultados').then((m) => (carregado = m));

const Preguicoso = lazy(carregar);

interface PropsResultados { result: CalculationResult; calculadoEm?: Date; snapshot?: FormSnapshot; acoes?: ReactNode; obsoleto?: boolean }

/** Usa o módulo direto quando já foi carregado (sem passar pelo fallback do Suspense no 1º quadro). */
export function CalculatorResultados(props: PropsResultados) {
  const C: ComponentType<PropsResultados> = carregado ? carregado.default : Preguicoso;
  return <C {...props} />;
}

export const precarregarResultados = () => carregar();
