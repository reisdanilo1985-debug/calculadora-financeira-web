/** Esqueleto leve exibido enquanto o chunk de uma aba carrega. */
export function AbaSkeleton() {
  return (
    <div role="status" aria-live="polite" className="w-full space-y-3 p-5 animate-pulse">
      <span className="sr-only">Carregando…</span>
      <div className="h-6 w-1/3 rounded bg-muted" />
      <div className="h-11 rounded bg-muted" />
      <div className="h-11 rounded bg-muted" />
      <div className="h-11 rounded bg-muted" />
      <div className="h-24 rounded bg-muted" />
    </div>
  );
}
