/** Formato dos itens da ajuda da 12C (catálogo, busca e "Executar exemplo"). */

export const CATEGORIAS_AJUDA = [
  'Financiamento e prestações',
  'Juros compostos e poupança',
  'Fluxo de caixa (VPL/TIR)',
  'Amortização',
  'Depreciação',
  'Calendário',
  'Estatística',
  'Percentuais e desconto',
  'Taxas (12× / 12÷)',
  'Operações e pilha',
] as const;
export type CategoriaAjuda = (typeof CATEGORIAS_AJUDA)[number];

export interface PassoAjuda {
  /**
   * Tokens do motor (vocabulário de @correcao/core `tokensParaTeclas`: f, g, CLEAR_REG, 12x, NPV, 123.45…).
   * Os passos de um item, concatenados em ordem, formam a sequência completa (autocontida).
   */
  teclas: string[];
  /** Explicação curta do passo. */
  texto: string;
  /** Visor esperado logo depois do passo (conferido pelo teste do motor), quando útil. */
  visor?: string;
}

export interface ItemAjuda {
  id: string;
  titulo: string;
  categoria: CategoriaAjuda;
  /** O problema, em uma frase. */
  resumo: string;
  /** Sinônimos e termos comuns (TIR=IRR, VPL=NPV, prestação=PMT…), usados só na busca. */
  sinonimos: string[];
  passos: PassoAjuda[];
  /** Exemplo numérico (enunciado com os valores). */
  exemplo: string;
  /** Resultado final no visor (formato BR, FIX do exemplo) e o valor numérico mostrado. */
  resultado: { visor: string; valor: number; descricao: string };
  /** Ideia baseada no guia HP 12C (p. do PDF); texto próprio. */
  referencia?: string;
}

/** O guia é brasileiro: os exemplos supõem o visor no modo BR (ON + `.`: vírgula decimal, ponto de milhar). */
export const VISOR_DO_EXEMPLO = 'BR' as const;
