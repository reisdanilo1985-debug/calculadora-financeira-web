/**
 * Leitura de números digitados em pt-BR (vírgula = decimal, ponto = milhar).
 *
 * Por que existe: `<input type="number">` e `Number(x)` leem "-10.000" como −10
 * (ponto decimal en-US). Numa tela de tesouraria isso muda a ordem de grandeza
 * sem aviso. Aqui toda entrada textual passa por UMA regra explícita, e o que
 * não tiver leitura única vira erro com mensagem — nunca conversão silenciosa.
 *
 * Regras (após trim; sinal opcional "+", "-" ou "−" no início):
 *  - Com vírgula: vírgula única = decimal; pontos só na parte inteira e em grupos
 *    de 3 ("1.234.567,89"). Ponto depois da vírgula ("1,234.56") → erro.
 *  - Sem vírgula e pontos em grupos de 3 ("10.000", "1.234.567") → milhar.
 *    Um ÚNICO ponto seguido de exatamente 3 dígitos ("1.048") é marcado
 *    `ambiguo` (en-US leria 1,048): quem chama decide se aceita como milhar
 *    (valores monetários) ou rejeita (taxas e fatores) — ver `lerNumeroPtBr`.
 *  - Sem vírgula e um único ponto que NÃO forma grupo de milhar ("14.4", "0.5")
 *    → ponto decimal (é a única leitura possível; também é o formato que o
 *    antigo `type=number` gravava no estado).
 *  - Letras, espaços internos, mais de uma vírgula ou grupos irregulares → erro.
 *  - Vazio / só espaços → `vazio` (nunca 0).
 *  - `number` finito passa direto (defaults e premissas do snapshot).
 *
 * Módulo puro (sem React/DOM): usado pela UI e pelo `buildBody` da Tesouraria.
 */

export type LeituraNumero =
  | { tipo: 'vazio' }
  | { tipo: 'ok'; valor: number; ambiguo: boolean; aviso?: string }
  | { tipo: 'erro'; mensagem: string };

export type LeituraLista =
  | { tipo: 'vazio' }
  | { tipo: 'ok'; valores: number[] }
  | { tipo: 'erro'; mensagem: string };

export interface OpcoesLeitura {
  /** Exige número inteiro (dias, nº de parcelas…). */
  inteiro?: boolean;
  /** Rejeita "1.048" (um ponto + 3 dígitos, sem vírgula) em vez de ler como milhar. */
  rejeitarAmbiguo?: boolean;
}

/** Parte inteira com milhar pt-BR: 1–3 dígitos (sem zero à esquerda) + grupos ".ddd". */
const MILHAR = /^[1-9]\d{0,2}(?:\.\d{3})+$/;
const EXEMPLO = 'ex.: 1.234,56';

const erro = (mensagem: string): LeituraNumero => ({ tipo: 'erro', mensagem });

/** Lê um valor pelas regras pt-BR descritas no topo do arquivo. */
export function parseNumeroPtBr(entrada: unknown): LeituraNumero {
  if (entrada === null || entrada === undefined) return { tipo: 'vazio' };
  if (typeof entrada === 'number') {
    return Number.isFinite(entrada)
      ? { tipo: 'ok', valor: entrada, ambiguo: false }
      : erro('Número inválido.');
  }
  if (typeof entrada !== 'string') return erro('Número inválido.');

  const s = entrada.trim();
  if (s === '') return { tipo: 'vazio' };

  const m = /^([+\-−]?)([\d.,]+)$/.exec(s);
  if (!m || !/\d/.test(m[2])) {
    return erro(`Número inválido — use dígitos, vírgula decimal e ponto de milhar (${EXEMPLO}).`);
  }
  const negativo = m[1] === '-' || m[1] === '−';
  const corpo = m[2];

  const virgulas = corpo.split(',').length - 1;
  let inteira: string;
  let decimal = '';
  let ambiguo = false;

  if (virgulas > 1) {
    return erro(`Mais de uma vírgula — a vírgula é o separador decimal (${EXEMPLO}).`);
  }
  if (virgulas === 1) {
    [inteira, decimal] = corpo.split(',');
    if (decimal.includes('.')) {
      return erro(`Formato misto: em pt-BR a vírgula é o decimal e o ponto, o milhar (${EXEMPLO}).`);
    }
    if (inteira.includes('.')) {
      if (!MILHAR.test(inteira)) return erro('Ponto de milhar mal posicionado (ex.: 1.234.567,89).');
      inteira = inteira.replace(/\./g, '');
    }
  } else {
    const pontos = corpo.split('.').length - 1;
    if (pontos === 0) {
      inteira = corpo;
    } else if (MILHAR.test(corpo)) {
      inteira = corpo.replace(/\./g, '');
      ambiguo = pontos === 1;
    } else if (pontos === 1) {
      [inteira, decimal] = corpo.split('.');
    } else {
      return erro('Ponto de milhar mal posicionado (ex.: 1.234.567,89).');
    }
  }

  // Só dígitos a partir daqui: a conversão abaixo é exata na leitura de string.
  const valor = Number(`${inteira || '0'}.${decimal || '0'}`);
  if (!Number.isFinite(valor)) return erro('Número fora do intervalo.');
  return { tipo: 'ok', valor: negativo && valor !== 0 ? -valor : valor, ambiguo };
}

/** `parseNumeroPtBr` + restrições do campo (inteiro, rejeição do ponto ambíguo). */
export function lerNumeroPtBr(entrada: unknown, opcoes: OpcoesLeitura = {}): LeituraNumero {
  const r = parseNumeroPtBr(entrada);
  if (r.tipo !== 'ok') return r;
  if (opcoes.rejeitarAmbiguo && r.ambiguo) {
    const txt = String(entrada).trim();
    return erro(`"${txt}" é ambíguo: use ${txt.replace('.', ',')} (decimal) ou ${txt.replace('.', '')} (milhar).`);
  }
  if (opcoes.inteiro && !Number.isInteger(r.valor)) return erro('Informe um número inteiro.');
  return r;
}

/**
 * Lista de inteiros ("126, 252; 378"): separadores vírgula, ponto e vírgula ou
 * espaço; cada item segue as regras pt-BR ("1.260" = 1260). Item inválido → erro
 * (antes era descartado em silêncio).
 */
export function parseListaInteirosPtBr(entrada: unknown): LeituraLista {
  if (entrada === null || entrada === undefined) return { tipo: 'vazio' };
  const itens: unknown[] = Array.isArray(entrada)
    ? entrada
    : typeof entrada === 'number'
      ? [entrada]
      : String(entrada).split(/[;,\s]+/).filter(t => t !== '');
  if (itens.length === 0) return { tipo: 'vazio' };
  const valores: number[] = [];
  for (const item of itens) {
    const r = lerNumeroPtBr(item, { inteiro: true });
    if (r.tipo !== 'ok') {
      return {
        tipo: 'erro',
        mensagem: `Item "${String(item)}" inválido: use inteiros separados por vírgula (ex.: 126, 252, 378).`,
      };
    }
    valores.push(r.valor);
  }
  return { tipo: 'ok', valores };
}

/**
 * Lista de valores em dinheiro ("39.000; 30.000; -21.000,50"): separador é ponto e
 * vírgula ou quebra de linha, porque a vírgula é o decimal.
 */
export function parseListaValoresPtBr(entrada: unknown): LeituraLista {
  const itens = String(entrada ?? '').split(/[;\n]+/).map(t => t.trim()).filter(t => t !== '');
  if (itens.length === 0) return { tipo: 'vazio' };
  const valores: number[] = [];
  for (const item of itens) {
    const r = parseNumeroPtBr(item);
    if (r.tipo !== 'ok') return { tipo: 'erro', mensagem: `Valor "${item}" inválido: separe com ponto e vírgula (ex.: 39.000; 30.000; 21.000).` };
    valores.push(r.valor);
  }
  return { tipo: 'ok', valores };
}

/**
 * Número → texto editável em pt-BR, sem separador de milhar ("14,4", "1000000",
 * "-10000"). A volta por `parseNumeroPtBr` devolve exatamente o mesmo número.
 */
export function formatarNumeroPtBr(n: number): string {
  if (!Number.isFinite(n)) return '';
  const s = String(n);
  const m = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/i.exec(s);
  if (!m) return s.replace('.', ',');
  // notação científica ("5e-324", "1.5e+21"): expande os dígitos exatos do mantissa, sem toFixed
  const [, sinal, int, frac = '', exp] = m;
  const digitos = int + frac;
  const e = Number(exp) + int.length; // posição da vírgula em relação ao início dos dígitos
  const texto = e <= 0
    ? `0,${'0'.repeat(-e)}${digitos}`
    : e >= digitos.length
      ? digitos + '0'.repeat(e - digitos.length)
      : `${digitos.slice(0, e)},${digitos.slice(e)}`;
  return sinal + texto;
}

/* ───────────────────────── Campos de formulário ─────────────────────────
 *
 * `lerCampo` é a regra única dos <NumberField> (e do schema zod abaixo).
 *
 * REGRA DE AMBIGUIDADE ("1.234", um ponto + exatamente 3 dígitos, sem vírgula):
 *  - tipo 'taxa'      → DECIMAL: "1.234" = 1,234. Taxas, fatores, preços unitários
 *                        e prêmios quase nunca passam de 999 e o hábito en-US de
 *                        digitar "1.234" é comum. Milhar em taxa exige vírgula
 *                        ("1.234,00") ou 2+ pontos ("1.234.567").
 *  - tipo 'monetario' → MILHAR: "1.234" = 1234 (valores em R$, patrimônio, spot).
 *  - tipo 'inteiro'   → MILHAR: "1.234" = 1234; decimais ("1,5" / "1.5") → erro.
 *  Demais formas: "1,5" e "1.5" = 1,5 · "1.234,56" = 1234,56 · "1234.56" = 1234,56.
 *
 * Colar: só as PONTAS são toleradas — sinal, marcador de moeda ("R$", "US$", "USD", conforme a moeda
 * do campo) e "%" (campos de taxa): "R$ 1.234,56" → 1234,56. Espaço/símbolo no meio ("1 2", "1%2"),
 * marcador de outra moeda e "%" fora de taxa → erro. O campo mostra um aviso quando o ponto é
 * ambíguo. Vazio → `vazio` (o campo decide; nunca vira 0 aqui).
 * Negativos só com `negativo: true`; `min`/`max` inclusivos.
 */

export type TipoCampo = 'taxa' | 'monetario' | 'inteiro';

export interface ConfigCampo {
  tipo: TipoCampo;
  min?: number;
  max?: number;
  /** Aceita sinal negativo (padrão: não). */
  negativo?: boolean;
  /** Moeda do campo monetário (padrão BRL): o marcador da outra moeda é recusado. */
  moeda?: 'BRL' | 'USD';
}

/**
 * Decoração aceita ao digitar/colar, só nas pontas: [sinal] [R$|US$|USD] [sinal] número [%].
 * Espaço só ao redor do marcador/sinal ("R$ 1.234,56", "- 5"); espaço ou "%" no MEIO do número
 * ("1 2", "1%2") é erro — antes a remoção global transformava em 12.
 */
const DECORADO = /^\s*([+\-−]?)\s*(R\$|US\$|USD)?\s*([+\-−]?)\s*([\d.,]+)\s*(%)?\s*$/i;

export function lerCampo(entrada: unknown, cfg: ConfigCampo): LeituraNumero {
  let bruto: unknown = entrada;
  if (typeof entrada === 'string') {
    const t = entrada.trim();
    if (t === '') return { tipo: 'vazio' };
    const m = DECORADO.exec(t);
    if (!m) {
      return { tipo: 'erro', mensagem: `Número inválido — sem espaços ou símbolos no meio (${EXEMPLO}).` };
    }
    const [, s1, marcador, s2, corpo, pct] = m;
    if (s1 && s2) return { tipo: 'erro', mensagem: 'Sinal duplicado.' };
    const moedaDoMarcador = marcador ? (marcador.toUpperCase() === 'R$' ? 'BRL' : 'USD') : undefined;
    if (moedaDoMarcador) {
      if (cfg.tipo !== 'monetario') return { tipo: 'erro', mensagem: 'Este campo não é um valor em moeda.' };
      const esperada = cfg.moeda ?? 'BRL';
      if (moedaDoMarcador !== esperada) {
        return { tipo: 'erro', mensagem: esperada === 'BRL' ? 'Este campo é em reais (R$): informe o valor já convertido.' : 'Este campo é em dólares (USD): informe o valor já convertido.' };
      }
    }
    if (pct && cfg.tipo !== 'taxa') return { tipo: 'erro', mensagem: 'O símbolo % só vale em campos de taxa.' };
    bruto = `${s1 || s2}${corpo}`;
  }
  const r = parseNumeroPtBr(bruto);
  if (r.tipo !== 'ok') return r;

  let valor = r.valor;
  let aviso: string | undefined;
  if (r.ambiguo && cfg.tipo === 'taxa') {
    // um ponto + 3 dígitos em taxa = decimal: reinterpreta "1.234" como "1,234"
    const t = String(bruto).trim().replace('.', ',');
    const d = parseNumeroPtBr(t);
    if (d.tipo !== 'ok') return d;
    valor = d.valor;
    aviso = `"${String(bruto).trim()}" lido como ${t} (em taxas o ponto é decimal; para milhar use 1.234,00).`;
  } else if (r.ambiguo && cfg.tipo !== 'taxa') {
    aviso = `"${String(bruto).trim()}" lido como ${String(valor).replace('.', ',')} (ponto + 3 dígitos = milhar).`;
  }
  if (cfg.tipo === 'inteiro' && !Number.isInteger(valor)) return { tipo: 'erro', mensagem: 'Informe um número inteiro.' };
  if (valor < 0 && !cfg.negativo) return { tipo: 'erro', mensagem: 'Este campo não aceita valor negativo.' };
  const fmt = (n: number) => formatarNumeroPtBr(n);
  if (cfg.min !== undefined && valor < cfg.min) return { tipo: 'erro', mensagem: `O mínimo é ${fmt(cfg.min)}.` };
  if (cfg.max !== undefined && valor > cfg.max) return { tipo: 'erro', mensagem: `O máximo é ${fmt(cfg.max)}.` };
  return { tipo: 'ok', valor, ambiguo: false, aviso };
}
