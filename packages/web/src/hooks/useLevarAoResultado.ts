import * as React from 'react';

/**
 * Em telas de uma coluna (< 1024 px) o resultado sai abaixo do formulário: quando ele chega, rola até ele.
 * Ponha o ref no contêiner do resultado, com `scroll-mt-*` para o cabeçalho fixo.
 */
export function useLevarAoResultado<T extends HTMLElement = HTMLElement>(resultado: unknown): React.RefObject<T> {
  const ref = React.useRef<T>(null);
  React.useEffect(() => {
    if (!resultado || !window.matchMedia?.('(max-width: 1023.98px)').matches) return;
    const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = window.requestAnimationFrame(() => ref.current?.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth', block: 'start' }));
    return () => window.cancelAnimationFrame(id);
  }, [resultado]);
  return ref;
}
