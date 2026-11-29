/**
 * Contagem do número do resultado (efeito de entrada). Só a APRESENTAÇÃO anima: o texto final é sempre
 * a string já formatada pelo core/`formatacao` (nunca recalculada aqui) e é o que fica no DOM durante
 * todo o tempo; os quadros intermediários são desenhados por CSS (`.contador[data-contando]::after`
 * lê `data-frame`). Assim leitores de tela, cópia e testes E2E veem o valor final sem esperar.
 * Os quadros usam `Number` apenas para o desenho dos números intermediários, nunca para valor financeiro.
 */

const NUMERO = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/;

/** Duração padrão da contagem (ms). */
export const DURACAO_CONTAGEM = 320;

/** Fração do valor final de onde a contagem parte (leitura imediata, sem "caça-níquel" a partir do zero). */
export const INICIO_CONTAGEM = 0.85;

/** Agrupa milhares com "." (pt-BR) em string de dígitos inteiros. */
function agrupar(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** easeOutCubic: arranque rápido, pouso suave. */
export function suavizar(p: number): number {
  const q = 1 - Math.min(1, Math.max(0, p));
  return 1 - q * q * q;
}

/** True se o texto tem um número que dá para animar. */
export function temNumero(final: string): boolean {
  return NUMERO.test(final);
}

/**
 * Quadro da contagem: troca o primeiro número de `final` por `alvo × suavizar(p)` com as mesmas casas
 * decimais e o mesmo agrupamento pt-BR. Em `p >= 1` devolve `final` idêntico (byte a byte).
 * `de` = fração do valor final de onde parte (0 = do zero).
 */
export function quadroContagem(final: string, p: number, de = 0): string {
  if (p >= 1) return final;
  const m = NUMERO.exec(final);
  if (!m) return final;
  const [inteiroTxt, decTxt = ''] = m[0].replace(/\./g, '').split(',');
  const casas = decTxt.length;
  const alvo = Number(`${inteiroTxt}${casas ? `.${decTxt}` : ''}`);
  if (!Number.isFinite(alvo)) return final;
  const atual = (alvo * (de + (1 - de) * suavizar(p))).toFixed(casas);
  const [i, d] = atual.split('.');
  const num = agrupar(i) + (d ? `,${d}` : '');
  return final.slice(0, m.index) + num + final.slice(m.index + m[0].length);
}

export function prefereMovimentoReduzido(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export interface OpcoesContagem {
  duracao?: number;
  /** Fração inicial do valor (padrão `INICIO_CONTAGEM`). */
  de?: number;
  /** Força reduzir (testes); padrão = `prefers-reduced-motion`. */
  reduzir?: boolean;
  raf?: (cb: (t: number) => void) => number;
  cancelarRaf?: (id: number) => void;
  agora?: () => number;
}

/**
 * Anima `el` (atributos `data-contando` e `data-frame`) de 0 até `final`. Retorna a função que cancela
 * e deixa o elemento no estado final. Sem animação (retorna no-op) com movimento reduzido, aba oculta
 * ou texto sem número.
 */
export function iniciarContagem(el: HTMLElement, final: string, op: OpcoesContagem = {}): () => void {
  const reduzir = op.reduzir ?? prefereMovimentoReduzido();
  const oculta = typeof document !== 'undefined' && document.hidden;
  if (reduzir || oculta || !temNumero(final)) return () => undefined;

  const duracao = op.duracao ?? DURACAO_CONTAGEM;
  const de = op.de ?? INICIO_CONTAGEM;
  // quadros num irmão aria-hidden (`.contador-camada`): o texto final nunca sai da árvore de acessibilidade
  const camada = el.querySelector?.('.contador-camada') ?? null;
  const desenhar = (q: string) => { el.dataset.frame = q; if (camada) camada.textContent = q; };
  const raf = op.raf ?? ((cb) => window.requestAnimationFrame(cb));
  const cancelarRaf = op.cancelarRaf ?? ((id) => window.cancelAnimationFrame(id));
  const agora = op.agora ?? (() => performance.now());
  const t0 = agora();
  let id = 0;
  let encerrado = false;

  const encerrar = () => {
    if (encerrado) return;
    encerrado = true;
    cancelarRaf(id);
    clearTimeout(fim);
    delete el.dataset.contando;
    delete el.dataset.frame;
    if (camada) camada.textContent = '';
  };
  const quadro = () => {
    const p = (agora() - t0) / duracao;
    if (p >= 1) { encerrar(); return; }
    desenhar(quadroContagem(final, p, de));
    id = raf(quadro);
  };

  desenhar(quadroContagem(final, 0, de));
  el.dataset.contando = '';
  id = raf(quadro);
  // rede de segurança: se o rAF for pausado (aba em segundo plano), o texto final reaparece
  const fim = setTimeout(encerrar, duracao + 250);
  return encerrar;
}
