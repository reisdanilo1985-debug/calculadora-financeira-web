/** Ícone próprio da aba 12C (calculadora em paisagem com "12C"; não é o logotipo de nenhuma marca). */
export function Icone12C({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      <rect x="1.5" y="5" width="21" height="14" rx="2" />
      <text x="12" y="15.2" textAnchor="middle" fontSize="8.6" fontWeight="700" fontFamily="ui-monospace, monospace" fill="currentColor" stroke="none">12C</text>
    </svg>
  );
}
