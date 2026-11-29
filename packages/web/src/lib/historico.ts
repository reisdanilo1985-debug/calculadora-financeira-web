/**
 * Histórico local de cálculos.
 *
 * Armazenamento: IndexedDB (assíncrono, sem o teto de ~5 MB do localStorage — um retrato com planilha de
 * 2.000 fluxos × 50 entradas estouraria; funciona offline e fica só no aparelho). Se o IndexedDB não existir
 * (modo privado antigo, ambientes sem suporte), cai para memória da sessão: nada quebra, só não persiste.
 * A lógica (dedupe, limite, ordem) é pura e testada separadamente do adaptador.
 */
import { lerSnapshot, type FormSnapshot } from '@/lib/snapshot';

export const LIMITE_HISTORICO = 50;
const BANCO = 'correcao-financeira';
const LOJA = 'historico';

export interface EntradaHistorico {
  id: string;
  /** epoch ms */
  criadoEm: number;
  tese: string;
  /** "Correção simples · CDI" */
  titulo: string;
  /** Linha-resumo do resultado */
  resumo: string;
  snapshot: FormSnapshot;
  appVersion: string;
}

/** Chave de igualdade das entradas: mesmas entradas = mesmo cálculo (o repetido sobe ao topo, não duplica). */
export function chaveEntradas(s: FormSnapshot): string {
  return JSON.stringify(s);
}

/** Insere a entrada no topo, remove repetida (mesmas entradas) e corta no limite (as mais antigas saem). */
export function inserirNoHistorico(lista: readonly EntradaHistorico[], nova: EntradaHistorico, limite = LIMITE_HISTORICO): EntradaHistorico[] {
  const chave = chaveEntradas(nova.snapshot);
  const resto = lista.filter(e => e.id !== nova.id && chaveEntradas(e.snapshot) !== chave);
  return [nova, ...resto].sort((a, b) => b.criadoEm - a.criadoEm).slice(0, limite);
}

/** Valida o que veio do armazenamento (dados antigos/corrompidos são descartados). */
export function entradaValida(x: unknown): EntradaHistorico | null {
  if (!x || typeof x !== 'object') return null;
  const e = x as Partial<EntradaHistorico>;
  const snap = lerSnapshot(e.snapshot);
  if (!snap || typeof e.id !== 'string' || typeof e.criadoEm !== 'number') return null;
  return {
    id: e.id,
    criadoEm: e.criadoEm,
    tese: String(e.tese ?? snap.thesis),
    titulo: String(e.titulo ?? ''),
    resumo: String(e.resumo ?? ''),
    snapshot: snap,
    appVersion: String(e.appVersion ?? ''),
  };
}

export function novoId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/* ───────────────────── adaptadores de armazenamento ───────────────────── */

export interface ArmazemHistorico {
  todos(): Promise<unknown[]>;
  /** Substitui todo o conteúdo (poucas entradas: simples e atômico numa transação). */
  gravar(lista: EntradaHistorico[]): Promise<void>;
}

export function armazemMemoria(): ArmazemHistorico {
  let dados: unknown[] = [];
  return { todos: async () => dados.map(d => structuredClone(d)), gravar: async l => { dados = l.map(d => structuredClone(d)); } };
}

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA, { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error);
    req.onblocked = () => falha(new Error('IndexedDB bloqueado'));
  });
}

export function armazemIndexedDB(): ArmazemHistorico {
  let banco: Promise<IDBDatabase> | null = null;
  const db = () => (banco ??= abrirBanco());
  const tx = async <T,>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> => {
    const d = await db();
    return new Promise((ok, falha) => {
      const t = d.transaction(LOJA, modo);
      const r = f(t.objectStore(LOJA));
      t.oncomplete = () => ok(r ? (r as IDBRequest<T>).result : undefined);
      t.onerror = () => falha(t.error);
      t.onabort = () => falha(t.error);
    });
  };
  return {
    todos: async () => ((await tx<unknown[]>('readonly', s => s.getAll())) ?? []),
    gravar: async lista => {
      await tx('readwrite', s => { s.clear(); lista.forEach(e => s.put(e)); });
    },
  };
}

let armazemPadrao: ArmazemHistorico | null = null;
function armazem(): ArmazemHistorico {
  if (!armazemPadrao) armazemPadrao = typeof indexedDB === 'undefined' ? armazemMemoria() : armazemIndexedDB();
  return armazemPadrao;
}
/** Só para testes: troca o armazém. */
export function definirArmazem(a: ArmazemHistorico | null): void { armazemPadrao = a; }

/* ───────────────────── API do histórico ───────────────────── */

type Ouvinte = () => void;
const ouvintes = new Set<Ouvinte>();
export function aoMudarHistorico(f: Ouvinte): () => void { ouvintes.add(f); return () => { ouvintes.delete(f); }; }
const avisar = () => ouvintes.forEach(f => f());

// Fila: gravações em sequência, para duas operações seguidas não se atropelarem (ler-modificar-gravar)
let fila: Promise<unknown> = Promise.resolve();
const serial = <T,>(f: () => Promise<T>): Promise<T> => { const p = fila.then(f, f); fila = p.catch(() => undefined); return p; };

export async function listarHistorico(): Promise<EntradaHistorico[]> {
  try {
    const brutos = await armazem().todos();
    return brutos.map(entradaValida).filter((e): e is EntradaHistorico => !!e).sort((a, b) => b.criadoEm - a.criadoEm);
  } catch {
    return [];
  }
}

export function salvarNoHistorico(e: Omit<EntradaHistorico, 'id' | 'criadoEm' | 'appVersion'> & Partial<Pick<EntradaHistorico, 'id' | 'criadoEm' | 'appVersion'>>): Promise<EntradaHistorico | null> {
  const completa: EntradaHistorico = {
    id: e.id ?? novoId(),
    criadoEm: e.criadoEm ?? Date.now(),
    appVersion: e.appVersion ?? (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''),
    tese: e.tese, titulo: e.titulo, resumo: e.resumo, snapshot: e.snapshot,
  };
  return serial(async () => {
    try {
      const atual = await listarHistorico();
      await armazem().gravar(inserirNoHistorico(atual, completa));
      avisar();
      return completa;
    } catch {
      return null; // cota cheia/armazenamento negado: o cálculo segue, só não é salvo
    }
  });
}

export function apagarDoHistorico(id: string): Promise<void> {
  return serial(async () => {
    const atual = await listarHistorico();
    await armazem().gravar(atual.filter(e => e.id !== id));
    avisar();
  });
}

export function limparHistorico(): Promise<void> {
  return serial(async () => { await armazem().gravar([]); avisar(); });
}
