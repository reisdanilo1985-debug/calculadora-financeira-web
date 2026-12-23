/** Catálogo por aba: quais cálculos cada tela oferece e em que grupos. */
import { CALCULADORES as BASE, GRUPOS as GRUPOS_BASE, CalcDef } from './calcConfig';
import { CALCULADORES_CONTABIL, CALCULADORES_CREDITO, GRUPOS_CONTABIL, GRUPOS_CREDITO } from './calcContabil';

export type AreaCalculo = 'tesouraria' | 'contabil';

export const CATALOGO: Record<AreaCalculo, { titulo: string; grupos: readonly string[]; calculos: CalcDef[] }> = {
  tesouraria: { titulo: 'Tesouraria', grupos: [...GRUPOS_BASE, ...GRUPOS_CREDITO], calculos: [...BASE, ...CALCULADORES_CREDITO] },
  contabil: { titulo: 'Contábil e débitos', grupos: GRUPOS_CONTABIL, calculos: CALCULADORES_CONTABIL },
};

/** Todos os cálculos das duas abas (a página inicial conta por esta lista). */
export const TODOS_CALCULOS: CalcDef[] = [...CATALOGO.tesouraria.calculos, ...CATALOGO.contabil.calculos];

export const calculoPorNome = (nome: string): CalcDef | undefined => TODOS_CALCULOS.find(c => c.nome === nome);
