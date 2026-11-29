/** Esqueleto leve exibido enquanto o chunk de uma aba carrega (brilho só em transform/opacity; parado com movimento reduzido). */
export function AbaSkeleton() {
  return (
    <div role="status" aria-live="polite" className="w-full space-y-3 p-5">
      <span className="sr-only">Carregando…</span>
      <div className="skel h-6 w-1/3" />
      <div className="skel h-11" />
      <div className="skel h-11" />
      <div className="skel h-11" />
      <div className="skel h-24" />
    </div>
  );
}

/** Esqueleto do cartão de resultado enquanto o cálculo/consulta está em andamento (só surge após 250 ms). */
export function ResultadoSkeleton() {
  return (
    <div role="status" aria-live="polite" data-testid="resultado-skeleton" className="skel-atrasado space-y-3 p-6">
      <span className="sr-only">Calculando…</span>
      <div className="grid grid-cols-2 gap-px border border-border">
        {[0, 1, 2, 3].map(i => <div key={i} className="skel h-20 rounded-none" />)}
      </div>
      <div className="skel h-32" />
    </div>
  );
}
