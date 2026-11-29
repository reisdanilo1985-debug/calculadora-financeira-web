/**
 * Ícone próprio da aba 12C: calculadora em paisagem com "12C" DESENHADO em traços (não é texto: o
 * `<text>` do SVG contaria como fonte < 12 px nas auditorias de legibilidade). Não é o logotipo de nenhuma marca.
 */
export function Icone12C({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false" className={className}>
      <rect x="1.5" y="5" width="21" height="14" rx="2" />
      {/* 1 */}<path strokeWidth="1.5" d="M5 10.6 6.8 9.2V14.8" />
      {/* 2 */}<path strokeWidth="1.5" d="M8.8 10.2C9 9.4 9.7 9 10.5 9c.9 0 1.6.6 1.6 1.4 0 .8-.6 1.3-1.4 1.9L8.9 14.8h3.3" />
      {/* C */}<path strokeWidth="1.5" d="M18.8 10.1C18.4 9.4 17.7 9 17 9c-1.4 0-2.3 1.2-2.3 3s.9 3 2.3 3c.7 0 1.4-.4 1.8-1.1" />
    </svg>
  );
}
