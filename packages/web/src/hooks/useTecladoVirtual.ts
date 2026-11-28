import { useEffect, useState } from 'react';

export interface TecladoVirtual {
  /** Teclado na tela provavelmente aberto (campo de texto focado em tela de toque, ou viewport visual encolhida). */
  aberto: boolean;
  /** Pixels da base do layout viewport cobertos pelo teclado (iOS: o viewport visual encolhe sem redimensionar o layout). */
  ocupado: number;
}

const CAMPO = 'INPUT,TEXTAREA,SELECT,[contenteditable=true]';
const SEM_TECLADO = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color']);

/**
 * Detecta o teclado virtual sem depender de um único mecanismo:
 *  - `visualViewport` (iOS Safari): `innerHeight − vv.height − vv.offsetTop` = área coberta;
 *  - foco em campo de texto com `pointer: coarse` (Android Chrome redimensiona o layout; aí `ocupado` = 0,
 *    mas o teclado ocupa ~40 % da tela e a barra inferior de abas deve sair do caminho).
 */
export function useTecladoVirtual(): TecladoVirtual {
  const [estado, setEstado] = useState<TecladoVirtual>({ aberto: false, ocupado: 0 });

  useEffect(() => {
    const vv = window.visualViewport;
    const toque = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    let focado = false;

    const atualizar = () => {
      const ocupado = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      const proxy = (focado && toque) || ocupado > 120;
      setEstado(prev => (prev.aberto === proxy && prev.ocupado === ocupado ? prev : { aberto: proxy, ocupado }));
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      focado = !!el?.matches?.(CAMPO) && !SEM_TECLADO.has((el as HTMLInputElement).type);
      atualizar();
    };
    const onFocusOut = () => {
      focado = false;
      // Troca de um campo para outro dispara focusout → focusin; espera o próximo quadro.
      window.setTimeout(atualizar, 0);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    vv?.addEventListener('resize', atualizar);
    vv?.addEventListener('scroll', atualizar);
    atualizar();
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      vv?.removeEventListener('resize', atualizar);
      vv?.removeEventListener('scroll', atualizar);
    };
  }, []);

  return estado;
}
