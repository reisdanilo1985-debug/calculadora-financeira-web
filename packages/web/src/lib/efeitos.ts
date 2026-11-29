/**
 * Efeitos globais mínimos (JS pequeno; o visual todo é CSS em index.css):
 *  - ondulação no toque (`--x/--y` no pointerdown de `.btn-ripple`, uma única vez por toque)
 *  - pausa do mesh âmbar quando a aba fica oculta (`html[data-oculta]`)
 *  - detecção de falta de backdrop-filter (`html[data-sem-vidro]` → fundo mais opaco)
 */
export function suportaVidro(): boolean {
  const c = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' ? CSS : null;
  if (!c) return true;
  return c.supports('backdrop-filter', 'blur(1px)') || c.supports('-webkit-backdrop-filter', 'blur(1px)');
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
    delete alvo.dataset.ripple;
    void alvo.offsetWidth; // reinicia a animação se o toque anterior ainda corre
    alvo.dataset.ripple = '';
  }, { passive: true });
  doc.addEventListener('animationend', (e) => {
    if (e.animationName === 'ripple') delete (e.target as HTMLElement).dataset.ripple;
  });
}
