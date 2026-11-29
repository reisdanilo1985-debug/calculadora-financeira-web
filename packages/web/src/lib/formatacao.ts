/**
 * Formatação numérica pt-BR CENTRAL. Toda exibição de número na UI passa por aqui:
 * vírgula decimal, ponto de milhar, nunca "." decimal.
 *
 * Regras:
 *  - Valor ausente / NaN / Infinity → "—" (nunca "NaN" nem "undefined").
 *  - Taxas (`fmtTaxa`): no máximo 4 casas (a.a., a.m., fatores percentuais).
 *  - `fmtPct`: casas fixas, escolhidas por quem chama (padrão 2).
 *  - `fmtAnos`: singular abaixo de 2 ("1,00 ano", "0,50 ano"), plural de 2 em diante.
 *  - Sem arredondamento de cálculo: só apresentação.
 */

const VAZIO = '—';
const LOCALE = 'pt-BR';

type Entrada = number | null | undefined;

const valido = (n: Entrada): n is number => typeof n === 'number' && Number.isFinite(n);

const cache = new Map<string, Intl.NumberFormat>();
function nf(min: number, max: number, extra: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const chave = `${min}|${max}|${JSON.stringify(extra)}`;
  let f = cache.get(chave);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: min, maximumFractionDigits: max, ...extra });
    cache.set(chave, f);
  }
  return f;
}

/** Evita "-0,00": valores que arredondam para zero perdem o sinal. */
function semMenosZero(texto: string): string {
  return /^[-−]/.test(texto) && !/[1-9]/.test(texto) ? texto.replace(/^[-−]/, '') : texto;
}

/** Número com casas fixas: fmtNum(1234.5) → "1.234,50". */
export function fmtNum(n: Entrada, casas = 2): string {
  return valido(n) ? semMenosZero(nf(casas, casas).format(n)) : VAZIO;
}

/** Inteiro com milhar: fmtInt(1234567) → "1.234.567". */
export function fmtInt(n: Entrada): string {
  return valido(n) ? nf(0, 0).format(n) : VAZIO;
}

/** Moeda: fmtBRL(1234.5) → "R$ 1.234,50" (espaço não separável do Intl). */
export function fmtBRL(n: Entrada, moeda = 'BRL'): string {
  return valido(n) ? semMenosZero(nf(2, 2, { style: 'currency', currency: moeda }).format(n)) : VAZIO;
}

/**
 * Percentual (valor JÁ em pontos percentuais: 12,5 → "12,50%"). `sinal` força "+" nos positivos.
 */
export function fmtPct(n: Entrada, casas = 2, opcoes: { sinal?: boolean } = {}): string {
  if (!valido(n)) return VAZIO;
  const t = semMenosZero(nf(casas, casas).format(n));
  return `${opcoes.sinal && !t.startsWith('-') && t !== fmtNum(0, casas) ? '+' : ''}${t}%`;
}

/**
 * Taxa (em pontos percentuais) com no máximo 4 casas e ao menos 2:
 * fmtTaxa(12.682503013196978) → "12,6825%"; fmtTaxa(10) → "10,00%".
 * Use `fmtTaxaNum` quando o "%" já vem do rótulo.
 */
export function fmtTaxaNum(n: Entrada, max = 4): string {
  if (!valido(n)) return VAZIO;
  return semMenosZero(nf(Math.min(2, max), Math.min(max, 4)).format(n));
}
export function fmtTaxa(n: Entrada, max = 4): string {
  const t = fmtTaxaNum(n, max);
  return t === VAZIO ? t : `${t}%`;
}

/** Fator de desconto/acumulado: fmtFator(0.892857142) → "0,892857". */
export function fmtFator(n: Entrada, casas = 6): string {
  return valido(n) ? nf(casas, casas).format(n) : VAZIO;
}

/** Duração em anos com unidade correta: "1,00 ano", "2,50 anos". */
export function fmtAnos(n: Entrada): string {
  if (!valido(n)) return VAZIO;
  const arred = Math.round(Math.abs(n) * 100) / 100;
  return `${fmtNum(n, 2)} ${arred < 2 ? 'ano' : 'anos'}`;
}

/** Plural simples: fmtQtd(1, 'parcela') → "1 parcela"; fmtQtd(12, 'parcela') → "12 parcelas". */
export function fmtQtd(n: number, singular: string, plural = `${singular}s`): string {
  return `${fmtInt(n)} ${n === 1 ? singular : plural}`;
}
