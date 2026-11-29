import { prefereMovimentoReduzido } from './contador';

/**
 * Efeitos globais mínimos (JS pequeno; o visual todo é CSS em index.css):
 *  - ondulação no toque (`--x/--y` no pointerdown de `.btn-ripple`, uma única vez por toque)
 *  - pausa do ticker quando a aba fica oculta (`html[data-oculta]`; o mesh de fundo é estático desde a Etapa 10)
 *  - detecção de falta de backdrop-filter (`html[data-sem-vidro]` → fundo mais opaco)
 */
export function suportaVidro(): boolean {
  const c = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' ? CSS : null;
  if (!c) return true;
  return c.supports('backdrop-filter', 'blur(1px)') || c.supports('-webkit-backdrop-filter', 'blur(1px)');
}

const ondas = new WeakMap<HTMLElement, Animation>();
/** Ondulação por Web Animations no ::after: reinicia sem forçar reflow (nada de `offsetWidth` no toque). */
function ondular(alvo: HTMLElement): void {
  alvo.dataset.ripple = '';
  try {
    ondas.get(alvo)?.cancel();
    const a = alvo.animate(
      [{ opacity: 0.9, transform: 'scale(0.05)' }, { opacity: 0, transform: 'scale(1)' }],
      { duration: 520, easing: 'ease-out', pseudoElement: '::after' },
    );
    ondas.set(alvo, a);
    const fim = () => { if (ondas.get(alvo) === a) delete alvo.dataset.ripple; };
    a.onfinish = fim; a.oncancel = fim;
  } catch { delete alvo.dataset.ripple; /* navegador sem pseudoElement: só o glow */ }
}

export function iniciarEfeitos(doc: Document = document): void {
  const raiz = doc.documentElement;
  if (!suportaVidro()) raiz.dataset.semVidro = '';

  const oculta = () => { if (doc.hidden) raiz.dataset.oculta = ''; else delete raiz.dataset.oculta; };
  doc.addEventListener('visibilitychange', oculta);
  oculta();

  doc.addEventListener('pointerdown', (e) => {
    const alvo = (e.target as Element | null)?.closest?.<HTMLElement>('.btn-ripple');
    if (!alvo || (alvo as HTMLButtonElement).disabled) return;
    const r = alvo.getBoundingClientRect();
    alvo.style.setProperty('--x', `${e.clientX - r.left}px`);
    alvo.style.setProperty('--y', `${e.clientY - r.top}px`);
    if (prefereMovimentoReduzido()) return;
    ondular(alvo);
  }, { passive: true });
}
