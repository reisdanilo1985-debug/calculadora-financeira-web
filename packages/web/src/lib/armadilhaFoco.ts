import * as React from 'react';

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Próximo alvo do Tab dentro de `foco` (lista de focáveis visíveis): dá a volta nas pontas. Puro, para teste. */
export function proximoFoco(total: number, atual: number, voltar: boolean): number {
  if (total <= 0) return -1;
  if (atual < 0) return voltar ? total - 1 : 0;
  return voltar ? (atual - 1 + total) % total : (atual + 1) % total;
}

/**
 * Contém Tab/Shift+Tab dentro de `ref` enquanto `ativo` e devolve o foco a quem abriu ao fechar
 * (gaveta com aria-modal que não é um Dialog do Radix).
 */
export function useArmadilhaFoco(ativo: boolean, ref: React.RefObject<HTMLElement | null>): void {
  // quem tinha o foco quando a gaveta abriu (capturado na renderização: o autoFocus da gaveta ainda não rodou)
  const abriuRef = React.useRef<HTMLElement | null>(null);
  if (ativo && !abriuRef.current && typeof document !== 'undefined') abriuRef.current = document.activeElement as HTMLElement | null;
  React.useEffect(() => {
    if (!ativo) return;
    const abriu = abriuRef.current;
    const aoTecla = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const raiz = ref.current;
      if (!raiz) return;
      const itens = Array.from(raiz.querySelectorAll<HTMLElement>(FOCAVEIS)).filter(el => el.offsetParent !== null || el === document.activeElement);
      const i = itens.indexOf(document.activeElement as HTMLElement);
      const dentro = raiz.contains(document.activeElement);
      const proximo = proximoFoco(itens.length, dentro ? i : -1, e.shiftKey);
      if (proximo < 0) return;
      // só intercepta nas pontas ou quando o foco escapou
      const naPonta = !dentro || (e.shiftKey ? i <= 0 : i === itens.length - 1);
      if (naPonta) { e.preventDefault(); itens[proximo].focus(); }
    };
    document.addEventListener('keydown', aoTecla, true);
    return () => {
      document.removeEventListener('keydown', aoTecla, true);
      abriuRef.current = null;
      if (abriu && abriu !== document.body && typeof abriu.focus === 'function' && document.contains(abriu)) abriu.focus();
    };
  }, [ativo, ref]);
}
