import React from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Copia o texto dado e confirma no próprio botão. */
export function CopiarResultado({ texto }: { texto: string }) {
  const [estado, setEstado] = React.useState<'pronto' | 'copiado' | 'falhou'>('pronto');
  React.useEffect(() => {
    if (estado === 'pronto') return;
    const t = window.setTimeout(() => setEstado('pronto'), 2500);
    return () => window.clearTimeout(t);
  }, [estado]);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(texto); setEstado('copiado'); } catch { setEstado('falhou'); }
  };
  return (
    <Button type="button" variant="outline" size="sm" className="gap-2 min-h-11 md:min-h-9" onClick={() => { void copiar(); }}>
      {estado === 'copiado' ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
      <span aria-live="polite">{estado === 'copiado' ? 'Copiado' : estado === 'falhou' ? 'Não deu para copiar' : 'Copiar resultado'}</span>
    </Button>
  );
}
