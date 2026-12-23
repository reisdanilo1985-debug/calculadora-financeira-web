/** Leitura e validação dos campos de entrada dos calculadores (Tesouraria e contábeis). */

import { z } from 'zod';
import { parseDataCivil } from '@correcao/core';

/** Aceita number ou string numérica (BR "1.234,56" ou "1234.56") e converte para number finito. */
export const numeroFlexivel = z
  .union([z.number(), z.string()])
  .transform((v, ctx) => {
    const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'deve ser um número válido' });
      return z.NEVER;
    }
    return n;
  });

/**
 * Data de entrada → DATA CIVIL (Date à meia-noite local), igual em qualquer fuso
 * de servidor (auditoria 2026-09-12, N02). `new Date('2026-03-01')` é meia-noite
 * UTC: num servidor em São Paulo virava 28/02 e o 30/360 contava 32 dias.
 *  - 'AAAA-MM-DD' / 'DD/MM/AAAA'  → a própria data;
 *  - datetime sem fuso            → a data escrita;
 *  - datetime com Z/deslocamento  → data civil do instante em America/Sao_Paulo.
 * Outros formatos (ex.: 'MM/DD/AAAA' lido em silêncio pelo Date) → 400.
 */
export const dataFlexivel = z
  .union([z.string(), z.date()])
  .transform((v, ctx) => {
    const d = v instanceof Date ? v : parseDataCivil(v);
    if (!d || isNaN(d.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'data inválida (use AAAA-MM-DD ou DD/MM/AAAA)',
      });
      return z.NEVER;
    }
    return d;
  });

/** Inteiro em [min, max], aceitando o mesmo formato flexível de numeroFlexivel. */
export const inteiroNaFaixa = (min: number, max: number, descricao: string) => {
  const msg = `deve ser um inteiro entre ${min} e ${max} (${descricao})`;
  return numeroFlexivel.pipe(z.number().int(msg).min(min, msg).max(max, msg));
};
