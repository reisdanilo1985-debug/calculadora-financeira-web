/**
 * Toque da tecla 12C: decide se o pointerdown/click deve registrar a entrada
 * e quanto tempo o realce verde fica ligado. A entrada roda no mesmo gesto,
 * sem esperar o fade. Desenhado do zero; não copia assets de outros apps.
 */

/** Fade CSS do realce verde (~150–250 ms) depois que a classe sai. */
export const DURACAO_TOQUE_MS = 200;
/** Tempo que a classe fica ligada para o verde aparecer (o fade é o CSS). */
export const HOLD_TOQUE_MS = 32;
/** Duração do tátil (fonte de verdade: haptico.ts, 20–30 ms). */
export { VIBRACAO_TOQUE_MS } from '@/lib/haptico';
export const CLASSE_TOQUE = 'hp-toque';

export function movimentoReduzido(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Agenda o fim do realce (imediato se prefers-reduced-motion: reduce). */
export function agendaFimDoToque(
  timer: { current: number },
  fim: () => void,
  duracao = DURACAO_TOQUE_MS,
): void {
  if (timer.current) globalThis.clearTimeout(timer.current);
  const ms = movimentoReduzido() ? 0 : duracao;
  timer.current = globalThis.setTimeout(() => {
    timer.current = 0;
    fim();
  }, ms) as unknown as number;
}

/**
 * Pointerdown (botão primário): marca o gesto para o click nativo não repetir a entrada.
 * Devolve true para o chamador apertar a tecla e acender o realce na hora.
 */
export function aoPointerDownTecla(e: { button: number; currentTarget: HTMLElement }): boolean {
  if (e.button !== 0) return false;
  e.currentTarget.dataset.hpTratado = '1';
  return true;
}

/**
 * Se o pointerdown não conseguiu vibrar (Chrome Android só autoriza em
 * pointerup/click/touchend), tenta de novo neste gesto de ativação.
 */
export function aoPointerUpTecla(e: { button: number; currentTarget: HTMLElement }, vibrar: () => boolean): void {
  if (e.button !== 0) return;
  if (e.currentTarget.dataset.hpVib === '0') {
    vibrar();
    e.currentTarget.dataset.hpVib = '1';
  }
}

/** Marca se o vibrate do pointerdown vingou, para o pointerup saber se precisa tentar de novo. */
export function marcarVibDoPointerDown(el: HTMLElement, ok: boolean): void {
  el.dataset.hpVib = ok ? '1' : '0';
}

/**
 * Click: se o pointerdown já tratou, só consome a marca.
 * Teclado (Enter/Espaço no botão) não passa pelo pointerdown — aí o click ativa.
 */
export function aoClickTecla(e: { currentTarget: HTMLElement }): 'suprimido' | 'ativado' {
  const el = e.currentTarget;
  if (el.dataset.hpTratado === '1') {
    delete el.dataset.hpTratado;
    return 'suprimido';
  }
  return 'ativado';
}
