import { lazy, type ComponentType } from 'react';
import type { CalculationResult } from '@/lib/api';

type Modulo = typeof import('@/components/results/CalculatorResultados');

/** Chunk do resultado da calculadora: carregado junto com a requisição, para o resultado já nascer pronto. */
let carregado: Modulo | null = null;
const carregar = () => import('@/components/results/CalculatorResultados').then((m) => (carregado = m));

const Preguicoso = lazy(carregar);

/** Usa o módulo direto quando já foi carregado (sem passar pelo fallback do Suspense no 1º quadro). */
export function CalculatorResultados(props: { result: CalculationResult }) {
  const C: ComponentType<{ result: CalculationResult }> = carregado ? carregado.default : Preguicoso;
  return <C {...props} />;
}

export const precarregarResultados = () => carregar();
