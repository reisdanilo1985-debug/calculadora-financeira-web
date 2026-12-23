/** Índices com uma variação por mês (espelha INDICES_MENSAIS do core). */
export const INDICES_MENSAIS: readonly string[] = ['IPCA', 'IGPM', 'INCC', 'INPC', 'IPCA_E', 'IPCA_15', 'IGP_DI', 'IPC_FIPE', 'TR'];

export const ehMensal = (indexType: string): boolean => INDICES_MENSAIS.includes(indexType);

/** Rótulos dos índices de preços acrescentados à Calculadora e ao Comparador. */
export const NOVOS_MENSAIS = [
  { value: 'INPC', label: 'INPC' },
  { value: 'IPCA_E', label: 'IPCA-E' },
  { value: 'IPCA_15', label: 'IPCA-15' },
  { value: 'IGP_DI', label: 'IGP-DI' },
  { value: 'IPC_FIPE', label: 'IPC-Fipe' },
  { value: 'TR', label: 'TR' },
] as const;
