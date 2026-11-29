/**
 * Limites de trabalho do produto (UI, rota POST /calcular e motor local usam os mesmos).
 * Evitam prazos/listas que prendem o processo ou estouram memória (revisão P0/P1, item 7).
 */
export const LIMITES = {
  /** Parcelas do Fluxo Completo (alinhado ao formulário). */
  maxParcelas: 600,
  /** Fluxos de caixa (Valor Presente) e amortizações/aportes cadastrados. */
  maxFluxos: 2000,
  /** Eventos após expandir amortizações/aportes periódicos. */
  maxEventos: 2000,
  /** Premissas futuras. */
  maxPremissas: 600,
  /** Intervalo de datas aceito (ano). */
  anoMin: 1900,
  anoMax: 2200,
} as const;

export const MSG_MAX_PARCELAS = `O prazo máximo é de ${LIMITES.maxParcelas} parcelas.`;
export const MSG_MAX_FLUXOS = `Limite de ${LIMITES.maxFluxos} fluxos/eventos por cálculo.`;
