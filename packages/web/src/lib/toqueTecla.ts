/**
 * Toque sensível das teclas (compartilhado com a 12C): realce verde que some em ~200 ms (fade CSS)
 * e háptico de 10 ms só em toque/ponteiro grosso. A ação continua no click nativo do botão.
 */

/** Fade CSS do realce verde (~150–250 ms) depois que a classe sai. */
export const DURACAO_TOQUE_MS = 200;
/** Tempo que a classe fica ligada para o verde aparecer (o fade é o CSS). */
export const HOLD_TOQUE_MS = 32;
/** Duração pedida do tátil (hapticoToque usa o mesmo valor). */
export const VIBRACAO_TOQUE_MS = 10;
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

/** Seletor dos botões táteis que ganham o realce/háptico. */
export const ALVOS_TOQUE =
  '.botao-tatil, .segmentos > button, .chips > button, .atalho-periodo, .secao-cab, [data-action-bar] button, [data-bottom-nav] button';

/** Háptico só com toque ou ponteiro grosso; mouse nunca (mesmo com `navigator.vibrate`). */
export function deveHapticoNoPonteiro(e: { pointerType?: string }): boolean {
  if (e.pointerType === 'mouse') return false;
  if (e.pointerType === 'touch') return true;
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/** Acha o botão-alvo habilitado a partir do alvo do evento. */
export function alvoDoToque(t: EventTarget | null): HTMLButtonElement | null {
  const el = (t as Element | null)?.closest?.('button');
  if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el.matches(ALVOS_TOQUE) ? (el as HTMLButtonElement) : null;
}

/**
 * Liga o toque em `doc` (captura): sem preventDefault, sem repetir a ação.
 * `vibrar` é injetável para teste. Devolve a função de desligar.
 */
export function ligarToqueTatil(doc: Document, vibrar: () => unknown): () => void {
  const timers = new WeakMap<HTMLElement, { current: number }>();
  const acender = (el: HTMLElement) => {
    el.classList.add(CLASSE_TOQUE);
    let t = timers.get(el);
    if (!t) { t = { current: 0 }; timers.set(el, t); }
    agendaFimDoToque(t, () => el.classList.remove(CLASSE_TOQUE), HOLD_TOQUE_MS);
  };
  const down = (e: Event) => {
    const pe = e as PointerEvent;
    const el = alvoDoToque(e.target);
    if (!el || !aoPointerDownTecla({ button: pe.button, currentTarget: el })) return;
    acender(el);
    if (deveHapticoNoPonteiro(pe)) vibrar();
  };
  const click = (e: Event) => {
    const el = alvoDoToque(e.target);
    if (!el) return;
    if (aoClickTecla({ currentTarget: el }) === 'suprimido') return;
    acender(el);
    if (deveHapticoNoPonteiro({})) vibrar(); // teclado: só com ponteiro grosso (coarse)
  };
  doc.addEventListener('pointerdown', down, true);
  doc.addEventListener('click', click, true);
  return () => { doc.removeEventListener('pointerdown', down, true); doc.removeEventListener('click', click, true); };
}
