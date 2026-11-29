/**
 * Vibração curta de confirmação (Android/Chrome).
 * iOS/Safari e desktop não têm `navigator.vibrate`: nada acontece e nada falha.
 * No Chrome Android a vibração só é aceita após ativação do usuário (pointerup/click/touchend;
 * pointerdown sozinho costuma ser ignorado). 10 ms some em muitos Samsung — usamos 25 ms.
 * Modo silencioso e “vibração ao toque” desligada no sistema também bloqueiam, fora do app.
 * prefers-reduced-motion NÃO silencia o tátil: no Samsung, “remover animações” liga esse
 * media query e não deve impedir o clique háptico (o fade visual da tecla continua respeitando).
 */
export const VIBRACAO_TOQUE_MS = 25;
const ERRO = [30, 60, 30];

function vibrar(padrao: number | number[]): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return !!navigator.vibrate(padrao);
  } catch {
    return false; // permissões/política do navegador: ignora
  }
}

export const hapticoToque = () => vibrar(VIBRACAO_TOQUE_MS);
export const hapticoErro = () => vibrar(ERRO);
