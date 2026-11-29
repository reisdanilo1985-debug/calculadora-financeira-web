import { CATEGORIAS_AJUDA, type ItemAjuda, type CategoriaAjuda } from './tipos';

/** minúsculas, sem acentos, só letras/números separados por espaço único. */
export function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

const STOPWORDS = new Set(['de', 'do', 'da', 'dos', 'das', 'o', 'a', 'os', 'as', 'um', 'uma', 'e', 'em', 'no', 'na', 'para', 'por', 'com', 'que', 'como']);

function termos(q: string): string[] {
  const t = normalizar(q).split(' ').filter(Boolean);
  const uteis = t.filter((x) => !STOPWORDS.has(x));
  return uteis.length ? uteis : t;
}

function palavras(s: string): string[] {
  return normalizar(s).split(' ').filter(Boolean);
}

/** Funções ainda "em breve" na 12C do app: a ajuda não as cobre (estado vazio honesto). */
const EM_BREVE: { re: RegExp; nome: string }[] = [
  { re: /\bjuros simples\b|\bint\b/, nome: 'INT (juros simples)' },
  { re: /\bprice\b/, nome: 'PRICE' },
  { re: /\bytm\b/, nome: 'YTM' },
  { re: /\bmem\b|\bmemoria\b/, nome: 'MEM' },
  { re: /\bprogram|\bprgm\b|\br s\b|\bsst\b|\bbst\b|\bgto\b|\bpse\b/, nome: 'programação' },
  { re: /\bsci\b|\bnotacao cientifica\b/, nome: 'notação científica (SCI)' },
];

/** Se a consulta pede algo que a 12C ainda não implementa, devolve o nome da função. */
export function funcaoEmBreve(consulta: string): string | null {
  const n = normalizar(consulta);
  return EM_BREVE.find((e) => e.re.test(n))?.nome ?? null;
}

function pontuar(item: ItemAjuda, ts: string[]): number {
  const titulo = palavras(item.titulo);
  const cat = palavras(item.categoria);
  const sin = item.sinonimos.flatMap(palavras);
  let total = 0;
  for (const t of ts) {
    const casa = (ws: string[]) => ws.some((w) => w === t || w.startsWith(t) || (t.length >= 4 && w.includes(t)));
    const exato = (ws: string[]) => ws.includes(t);
    let p = 0;
    if (exato(titulo)) p = 6; else if (casa(titulo)) p = 4;
    else if (exato(sin)) p = 5; else if (casa(sin)) p = 3;
    else if (casa(cat)) p = 2;
    if (p === 0) return 0; // todos os termos precisam casar
    total += p;
  }
  return total;
}

/** Busca sem acento/caixa, com sinônimos; todos os termos úteis devem casar. Mais relevantes primeiro; consulta vazia → todos. */
export function buscarAjuda(itens: readonly ItemAjuda[], consulta: string): ItemAjuda[] {
  const ts = termos(consulta);
  if (ts.length === 0) return [...itens];
  const bloqueada = funcaoEmBreve(consulta) !== null;
  if (bloqueada) return [];
  return itens
    .map((it, i) => ({ it, p: pontuar(it, ts), i }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map((x) => x.it);
}

/** Agrupa por categoria na ordem estável de CATEGORIAS_AJUDA (categorias vazias somem). */
export function agruparPorCategoria(itens: readonly ItemAjuda[]): { categoria: CategoriaAjuda; itens: ItemAjuda[] }[] {
  return CATEGORIAS_AJUDA.map((categoria) => ({ categoria, itens: itens.filter((i) => i.categoria === categoria) })).filter((g) => g.itens.length > 0);
}
