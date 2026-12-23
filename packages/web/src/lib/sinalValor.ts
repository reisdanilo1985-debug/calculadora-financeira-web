/**
 * Valor com sinal escolhido por botão. O teclado numérico do Android não tem "−", então o sinal
 * sai do texto do campo e vira um botão. O valor guardado continua UM texto só ("-1.000"): o botão
 * apenas mostra ou troca o sinal dele, e a conta lê o mesmo que leria se o menos fosse digitado.
 */
import { formatarNumeroPtBr } from '@/lib/numeroPtBr';

export interface ValorComSinal {
  negativo: boolean;
  /** O que aparece no campo, sem o sinal. */
  texto: string;
}

const SINAL = /^\s*([+\-−])\s*(.*)$/s;

export function separarSinal(valor: unknown): ValorComSinal {
  const t = typeof valor === 'number' ? formatarNumeroPtBr(valor) : valor == null ? '' : String(valor);
  const m = SINAL.exec(t);
  return m ? { negativo: m[1] !== '+', texto: m[2] } : { negativo: false, texto: t };
}

/** Campo vazio com "saída" escolhida guarda só "-": o sinal não se perde antes do primeiro dígito. */
export const juntarSinal = (negativo: boolean, texto: string): string => (negativo ? `-${texto}` : texto);

/** Texto digitado ou colado: se trouxer sinal, vale o dele; senão, continua o do botão. */
export function digitarComSinal(atual: unknown, digitado: string): string {
  const { negativo, texto } = SINAL.test(digitado) ? separarSinal(digitado) : { negativo: separarSinal(atual).negativo, texto: digitado };
  return juntarSinal(negativo, texto);
}

/** Sem valor: vazio ou só o sinal escolhido. */
export const semValor = (valor: unknown): boolean =>
  valor === undefined || valor === null || /^\s*[+\-−]?\s*$/.test(String(valor));
