/**
 * Reexporta o utilitário compartilhado de toque (`@/lib/toqueTecla`).
 * Fonte única: 25 ms, retry no pointerup, realce verde.
 */
export {
  aoClickTecla,
  aoPointerDownTecla,
  aoPointerUpTecla,
  marcarVibDoPointerDown,
  agendaFimDoToque,
  movimentoReduzido,
  CLASSE_TOQUE,
  HOLD_TOQUE_MS,
  DURACAO_TOQUE_MS,
  VIBRACAO_TOQUE_MS,
} from '@/lib/toqueTecla';
