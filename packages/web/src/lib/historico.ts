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
  /**
   * Lê e substitui o conteúdo na MESMA transação (readwrite): duas abas não perdem nem ressuscitam
   * itens. `f` é síncrona (uma transação IndexedDB encerra se esperar outra coisa).
   */
  transformar(f: (atual: unknown[]) => EntradaHistorico[]): Promise<void>;
}

export function armazemMemoria(): ArmazemHistorico {
  let dados: unknown[] = [];
  return {
    todos: async () => dados.map(d => structuredClone(d)),
    transformar: async f => { dados = f(dados.map(d => structuredClone(d))).map(d => structuredClone(d)); },
  };
}

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const req = indexedDB.open(BANCO, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LOJA, { keyPath: 'id' });
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => d.close(); // não bloqueia atualização de outra aba
      ok(d);
    };
    req.onerror = () => falha(req.error);
    req.onblocked = () => falha(new Error('IndexedDB bloqueado'));
  });
}

export function armazemIndexedDB(): ArmazemHistorico {
  let banco: Promise<IDBDatabase> | null = null;
  const db = () => (banco ??= abrirBanco().catch(e => { banco = null; throw e; }));
  return {
    todos: async () => {
      const d = await db();
      return new Promise<unknown[]>((ok, falha) => {
        const t = d.transaction(LOJA, 'readonly');
        const r = t.objectStore(LOJA).getAll();
        t.oncomplete = () => ok(r.result);
        t.onerror = () => falha(t.error);
        t.onabort = () => falha(t.error);
      });
    },
    transformar: async f => {
      const d = await db();
      return new Promise<void>((ok, falha) => {
        const t = d.transaction(LOJA, 'readwrite');
        const s = t.objectStore(LOJA);
        const lido = s.getAll();
        lido.onsuccess = () => {
          try {
            const novo = f(lido.result);
            s.clear();
            novo.forEach(e => s.put(e));
          } catch (e) { t.abort(); falha(e); }
        };
        t.oncomplete = () => ok();
        t.onerror = () => falha(t.error);
        t.onabort = () => falha(t.error ?? new Error('Transação abortada'));
      });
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
const avisarLocal = () => ouvintes.forEach(f => f());

// Sincronização entre abas: BroadcastChannel (ou evento `storage` como plano B)
const CANAL = 'correcao-historico';
let canal: BroadcastChannel | null = null;
if (typeof BroadcastChannel !== 'undefined') {
  canal = new BroadcastChannel(CANAL);
  canal.onmessage = () => avisarLocal();
} else if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => { if (e.key === CANAL) avisarLocal(); });
}
const avisar = () => {
  avisarLocal();
  try {
    if (canal) canal.postMessage('mudou');
    else if (typeof localStorage !== 'undefined') localStorage.setItem(CANAL, String(Date.now()));
  } catch { /* sem canal: só esta aba atualiza */ }
};

/** Falhas de gravação (cota cheia, armazenamento negado) chegam à interface por aqui. */
const ouvintesFalha = new Set<(mensagem: string) => void>();
export function aoFalharHistorico(f: (mensagem: string) => void): () => void { ouvintesFalha.add(f); return () => { ouvintesFalha.delete(f); }; }
const MSG_FALHA = 'Não foi possível atualizar o histórico deste aparelho (armazenamento cheio ou bloqueado). O cálculo não foi afetado.';
const avisarFalha = () => ouvintesFalha.forEach(f => f(MSG_FALHA));

// Fila: operações desta aba em sequência (a atomicidade entre abas vem da transação única)
let fila: Promise<unknown> = Promise.resolve();
const serial = <T,>(f: () => Promise<T>): Promise<T> => { const p = fila.then(f, f); fila = p.catch(() => undefined); return p; };

const validas = (brutos: unknown[]): EntradaHistorico[] =>
  brutos.map(entradaValida).filter((e): e is EntradaHistorico => !!e).sort((a, b) => b.criadoEm - a.criadoEm);

export async function listarHistorico(): Promise<EntradaHistorico[]> {
  try {
    return validas(await armazem().todos());
  } catch {
    return [];
  }
}

/** Aplica a mudança (ler + gravar na mesma transação). Devolve false (e avisa a interface) se falhar. */
async function mutar(f: (atual: EntradaHistorico[]) => EntradaHistorico[]): Promise<boolean> {
  try {
    await armazem().transformar(brutos => f(validas(brutos)));
    avisar();
    return true;
  } catch {
    avisarFalha();
    return false;
  }
}

export function salvarNoHistorico(e: Omit<EntradaHistorico, 'id' | 'criadoEm' | 'appVersion'> & Partial<Pick<EntradaHistorico, 'id' | 'criadoEm' | 'appVersion'>>): Promise<EntradaHistorico | null> {
  const completa: EntradaHistorico = {
    id: e.id ?? novoId(),
    criadoEm: e.criadoEm ?? Date.now(),
    appVersion: e.appVersion ?? (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : ''),
    tese: e.tese, titulo: e.titulo, resumo: e.resumo, snapshot: e.snapshot,
  };
  return serial(async () => ((await mutar(atual => inserirNoHistorico(atual, completa))) ? completa : null));
}

export function apagarDoHistorico(id: string): Promise<boolean> {
  return serial(() => mutar(atual => atual.filter(e => e.id !== id)));
}

export function limparHistorico(): Promise<boolean> {
  return serial(() => mutar(() => []));
}
