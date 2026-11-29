import { z } from 'zod';
import { lerCampo, type ConfigCampo } from './numeroPtBr';

/**
 * Schema zod para campos numéricos pt-BR (react-hook-form/zodResolver): aceita
 * string digitada ("1,5", "1.234,56") ou number e devolve number. Obrigatório por
 * padrão; `{ opcional: true }` aceita vazio (→ undefined). Mesma regra do <NumberField>.
 */
export function numeroPtBrSchema(cfg: ConfigCampo, opcoes: { opcional?: boolean } = {}) {
  return z.any().transform((v, ctx): number | undefined => {
    const r = lerCampo(v, cfg);
    if (r.tipo === 'ok') return r.valor;
    if (r.tipo === 'vazio') {
      if (opcoes.opcional) return undefined;
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Campo obrigatório.' });
      return z.NEVER;
    }
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: r.mensagem });
    return z.NEVER;
  });
}
