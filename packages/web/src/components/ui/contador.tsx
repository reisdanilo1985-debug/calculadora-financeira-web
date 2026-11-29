import * as React from 'react';
import { iniciarContagem } from '@/lib/contador';
import { cn } from '@/lib/utils';

/**
 * Número que "assenta" (de ~85% até o valor) ao aparecer. O DOM sempre contém o texto final
 * (leitor de tela, cópia, testes); os quadros vão num irmão `aria-hidden` (`.contador-camada`).
 */
export function Contador({ texto, className }: { texto: string; className?: string }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    return el ? iniciarContagem(el, texto) : undefined;
  }, [texto]);
  return (
    <span ref={ref} className={cn('contador', className)} data-final={texto}>
      {texto}
      <span className="contador-camada" aria-hidden="true" />
    </span>
  );
}
