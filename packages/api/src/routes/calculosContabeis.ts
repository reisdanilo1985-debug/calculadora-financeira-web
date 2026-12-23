/**
 * Cálculos contábeis, de débitos, crédito, aplicações e projetos, servidos pela
 * mesma rota da Tesouraria (POST /api/tesouraria/calc/:nome).
 *
 * Os que dependem de série oficial buscam o dado aqui, no cache do Banco Central:
 * a tela nunca manda taxa de índice.
 */

import { z } from 'zod';
import {
  INDICES_MENSAIS,
  INICIO_TAXA_LEGAL,
  IndexType,
  TaxaMensal,
  arrendamento,
  cet,
  custoAmortizado,
  debitoJudicial,
  depositosRegulares,
  financiamento,
  jurosTaxaLegal,
  poupanca,
  projeto,
  rendaFixaLiquida,
  tituloVna,
  toISODate,
  tributoEmAtraso,
} from '@correcao/core';
import { SERIE_AUXILIAR, getIndexDataWithCache } from '../services/BCBService';
import { dataFlexivel, inteiroNaFaixa, numeroFlexivel } from './validacao';

/** Série mensal do cache → taxas por mês, cobrindo os meses inteiros de [inicio, fim]. */
async function serieMensal(serie: IndexType, inicio: Date, fim: Date): Promise<{ taxas: TaxaMensal[]; aviso?: string }> {
  const { data, warning } = await getIndexDataWithCache(
    serie,
    new Date(inicio.getFullYear(), inicio.getMonth(), 1),
    new Date(fim.getFullYear(), fim.getMonth() + 1, 0)
  );
  return { taxas: data.map(p => ({ ano: p.date.getFullYear(), mes: p.date.getMonth() + 1, taxa: p.value })), aviso: warning };
}

/** Datas do resultado saem como dia civil 'AAAA-MM-DD', o mesmo em qualquer fuso. */
export function comDatasCivis(v: unknown): unknown {
  if (v instanceof Date) return toISODate(v);
  if (Array.isArray(v)) return v.map(comDatasCivis);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, comDatasCivis(x)]));
  return v;
}

const comAviso = <T extends object>(r: T, ...avisos: (string | undefined)[]): T & { avisoFonte?: string } => {
  const texto = [...new Set(avisos.filter(Boolean))].join(' ');
  return texto ? { ...r, avisoFonte: texto } : r;
};

const naoNegativo = numeroFlexivel.pipe(z.number().min(0, 'não pode ser negativo'));
const positivo = numeroFlexivel.pipe(z.number().positive('deve ser maior que zero'));
const taxa = numeroFlexivel.pipe(z.number().gt(-1, 'deve ser maior que −100%').max(100, 'taxa alta demais: confira se digitou em %'));
const parcelas = inteiroNaFaixa(1, 1200, 'número de períodos');
const porAno = numeroFlexivel.pipe(z.number().refine(n => [1, 2, 4, 12].includes(n), 'deve ser 1, 2, 4 ou 12'));
/** Prazos longos demais só gastam processamento: 60 anos cobrem qualquer débito real. */
const MAX_ANOS = 60;
const intervalo = <T extends z.ZodRawShape>(forma: T, de: string, ate: string) =>
  z.object(forma).superRefine((b: any, ctx) => {
    if (b[de] && b[ate] && b[ate].getFullYear() - b[de].getFullYear() > MAX_ANOS) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [ate], message: `o período não pode passar de ${MAX_ANOS} anos` });
    }
  });

export const SCHEMAS_CONTABEIS: Record<string, z.ZodTypeAny> = {
  'tributo-atraso': intervalo({ valor: positivo, vencimento: dataFlexivel, pagamento: dataFlexivel }, 'vencimento', 'pagamento'),
  'taxa-legal': intervalo({ valor: positivo, inicio: dataFlexivel, fim: dataFlexivel }, 'inicio', 'fim'),
  'debito-judicial': intervalo({
    valor: positivo,
    dataValor: dataFlexivel,
    dataFinal: dataFlexivel,
    inicioJuros: dataFlexivel.optional(),
    indice: z.enum(['SEM', ...INDICES_MENSAIS] as [string, ...string[]]),
    regimeJuros: z.enum(['misto', 'um-por-cento', 'taxa-legal', 'sem-juros']),
    multa: naoNegativo.optional(),
    honorarios: naoNegativo.optional(),
  }, 'dataValor', 'dataFinal'),
  'custo-amortizado': z.object({
    principal: positivo, custosTransacao: naoNegativo, taxaContratualAa: taxa, periodos: parcelas, porAno,
    sistema: z.enum(['bullet', 'price', 'sac']),
  }),
  arrendamento: z.object({
    parcela: positivo, periodos: parcelas, porAno, taxaAa: taxa, pagamento: z.enum(['inicio', 'fim']),
    custosDiretos: naoNegativo.optional(), incentivos: naoNegativo.optional(), restauracao: naoNegativo.optional(),
    periodosDepreciacao: parcelas.optional(),
  }),
  financiamento: z.object({
    acharTermo: z.enum(['parcela', 'taxa', 'prazo', 'valor']),
    valor: positivo.optional(), parcela: positivo.optional(), taxa: taxa.optional(), prazo: parcelas.optional(),
  }),
  'depositos-regulares': z.object({
    acharTermo: z.enum(['final', 'deposito', 'taxa', 'prazo']),
    deposito: positivo.optional(), taxa: taxa.optional(), prazo: parcelas.optional(), valorFinal: positivo.optional(),
  }),
  cet: z.object({
    valor: positivo, dataLiberacao: dataFlexivel, dataPrimeiraParcela: dataFlexivel, prazo: inteiroNaFaixa(1, 480, 'número de parcelas'),
    parcela: positivo.optional(), taxa: taxa.optional(), tarifas: naoNegativo.optional(), iof: naoNegativo.optional(),
    seguros: naoNegativo.optional(), custoMensal: naoNegativo.optional(),
  }),
  'renda-fixa-liquida': intervalo({
    valor: positivo, aplicacao: dataFlexivel, resgate: dataFlexivel, taxaBrutaAa: taxa, cdiAa: taxa.optional(), taxaIsentaAa: taxa.optional(),
  }, 'aplicacao', 'resgate'),
  poupanca: intervalo({ valor: positivo, deposito: dataFlexivel, resgate: dataFlexivel }, 'deposito', 'resgate'),
  'titulo-vna': intervalo({
    tipo: z.enum(['NTNB', 'NTNB-PRINCIPAL', 'LFT']), liquidacao: dataFlexivel, vencimento: dataFlexivel, taxaAa: taxa, vna: positivo,
    quantidade: positivo.optional(),
  }, 'liquidacao', 'vencimento'),
  projeto: z.object({
    investimento: positivo, fluxos: z.array(numeroFlexivel).min(1, 'informe ao menos um fluxo').max(600, 'no máximo 600 fluxos'), taxaMinima: taxa,
    taxaFinanciamento: taxa.optional(), taxaReinvestimento: taxa.optional(),
  }),
};

const CALCULOS: Record<string, (body: any) => unknown | Promise<unknown>> = {
  'tributo-atraso': async b => {
    const { taxas, aviso } = await serieMensal(SERIE_AUXILIAR.SELIC_MES, b.vencimento, b.pagamento);
    return comAviso(tributoEmAtraso({ ...b, selicMensal: taxas }), aviso);
  },
  'taxa-legal': async b => {
    const { taxas, aviso } = await serieMensal(SERIE_AUXILIAR.TAXA_LEGAL, b.inicio, b.fim);
    return comAviso(jurosTaxaLegal({ ...b, taxaLegalMensal: taxas }), aviso);
  },
  'debito-judicial': async b => {
    const comIndice = b.indice !== 'SEM';
    const usaLegal = (b.regimeJuros === 'misto' || b.regimeJuros === 'taxa-legal') && b.dataFinal > INICIO_TAXA_LEGAL;
    const [indice, legal] = await Promise.all([
      comIndice ? serieMensal(b.indice as IndexType, b.dataValor, b.dataFinal) : undefined,
      usaLegal ? serieMensal(SERIE_AUXILIAR.TAXA_LEGAL, INICIO_TAXA_LEGAL, b.dataFinal) : undefined,
    ]);
    return comAviso(
      debitoJudicial({ ...b, indiceMensal: indice?.taxas, nomeIndice: b.indice, taxaLegalMensal: legal?.taxas }),
      indice?.aviso, legal?.aviso
    );
  },
  'custo-amortizado': custoAmortizado,
  arrendamento,
  financiamento,
  'depositos-regulares': depositosRegulares,
  cet,
  'renda-fixa-liquida': rendaFixaLiquida,
  poupanca: async b => {
    const { data, warning } = await getIndexDataWithCache(SERIE_AUXILIAR.POUPANCA, b.deposito, b.resgate);
    return comAviso(poupanca({ ...b, rendimentos: data.map(p => ({ data: p.date, taxa: p.value })) }), warning);
  },
  'titulo-vna': tituloVna,
  projeto,
};

export const CALCULOS_CONTABEIS: Record<string, (body: any) => Promise<unknown>> = Object.fromEntries(
  Object.entries(CALCULOS).map(([nome, fn]) => [nome, async (body: any) => comDatasCivis(await fn(body))])
);
