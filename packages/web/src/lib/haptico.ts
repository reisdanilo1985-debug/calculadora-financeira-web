/** Vibração curta de confirmação (Android/Chrome). iOS/Safari e desktop não têm `navigator.vibrate`: nada acontece e nada falha. */
const TOQUE = 10;
const ERRO = [30, 60, 30];

function vibrar(padrao: number | number[]): boolean {
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return navigator.vibrate(padrao);
  } catch {
    return false; // permissões/política do navegador: ignora
  }
}

export const hapticoToque = () => vibrar(TOQUE);
export const hapticoErro = () => vibrar(ERRO);
