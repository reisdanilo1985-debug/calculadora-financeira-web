/**
 * Modo paisagem da aba 12C: tela cheia + trava de orientação, com saída limpa.
 *
 * Regras (Etapa 12):
 *  - `entrar()` DEVE ser chamado dentro de um gesto do usuário (toque): `requestFullscreen()` é
 *    disparado de forma síncrona, antes de qualquer `await`; o `lock('landscape')` vem depois, quando
 *    a tela cheia já foi concedida (exigência do Chrome/Android).
 *  - Qualquer falha (API ausente, NotSupportedError, SecurityError, promessa rejeitada) é engolida:
 *    o resultado diz o que funcionou, e a UI cai no aviso "Gire o celular".
 *  - Sair por gesto do sistema (Esc/voltar) NÃO reentra sozinho; `sair()` só desfaz o que `entrar()` fez.
 * Dependências injetáveis (`AmbienteModo`) para testar com mocks (o projeto roda vitest em Node).
 */
export interface AmbienteModo {
  doc: {
    documentElement: { requestFullscreen?: () => Promise<void>; webkitRequestFullscreen?: () => unknown };
    fullscreenElement?: unknown;
    exitFullscreen?: () => Promise<void>;
    addEventListener: (t: string, f: () => void) => void;
    removeEventListener: (t: string, f: () => void) => void;
  };
  orientacao?: { lock?: (o: string) => Promise<void>; unlock?: () => void } | null;
}

export interface EstadoModo {
  /** Usuário tocou para entrar (ou continuou sem tela cheia): a calculadora pode ser exibida. */
  entrou: boolean;
  telaCheia: boolean;
  travado: boolean;
  /** Pedidos de tela cheia/trava ainda em andamento (a UI não mostra o aviso "gire" nesse intervalo). */
  tentando: boolean;
}

export interface ResultadoEntrada { telaCheia: boolean; travado: boolean }

export function ambientePadrao(): AmbienteModo | null {
  if (typeof document === 'undefined') return null;
  return { doc: document as unknown as AmbienteModo['doc'], orientacao: (typeof screen !== 'undefined' ? screen.orientation : null) as AmbienteModo['orientacao'] };
}

export function criarModoPaisagem(amb: AmbienteModo | null = ambientePadrao()) {
  let estado: EstadoModo = { entrou: false, telaCheia: false, travado: false, tentando: false };
  const ouvintes = new Set<() => void>();
  let pedimosTelaCheia = false;
  let ouvindo = false;

  const definir = (p: Partial<EstadoModo>) => {
    const novo = { ...estado, ...p };
    if (novo.entrou === estado.entrou && novo.telaCheia === estado.telaCheia && novo.travado === estado.travado && novo.tentando === estado.tentando) return;
    estado = novo;
    ouvintes.forEach(f => f());
  };
  const soltarTrava = () => { try { amb?.orientacao?.unlock?.(); } catch { /* sem trava ativa */ } };

  // Esc / "voltar" do sistema: a tela cheia some sem passar por sair(); a aba segue funcional, sem reentrada
  const aoMudarTelaCheia = () => {
    const ativa = !!amb?.doc.fullscreenElement;
    if (!ativa && estado.telaCheia) { soltarTrava(); definir({ telaCheia: false, travado: false }); }
  };
  const ouvir = () => {
    if (ouvindo || !amb) return;
    amb.doc.addEventListener('fullscreenchange', aoMudarTelaCheia);
    ouvindo = true;
  };

  /** Toque de entrada. Devolve o que funcionou; nunca rejeita. */
  async function entrar(): Promise<ResultadoEntrada> {
    definir({ entrou: true, tentando: true });
    if (!amb) { definir({ tentando: false }); return { telaCheia: false, travado: false }; }
    ouvir();
    let telaCheia = false;
    try {
      const el = amb.doc.documentElement;
      // síncrono, dentro do gesto
      const p = el.requestFullscreen ? el.requestFullscreen() : (el.webkitRequestFullscreen?.(), undefined);
      if (p && typeof (p as Promise<void>).then === 'function') await p;
      telaCheia = !!(el.requestFullscreen || el.webkitRequestFullscreen);
      pedimosTelaCheia = telaCheia;
    } catch { telaCheia = false; }
    let travado = false;
    try {
      if (amb.orientacao?.lock) { await amb.orientacao.lock('landscape'); travado = true; }
    } catch { travado = false; }
    // Saiu (sair()) enquanto as promessas corriam: desfaz o que acabou de conseguir
    if (!estado.entrou) { desfazer(telaCheia, travado); return { telaCheia: false, travado: false }; }
    definir({ telaCheia, travado, tentando: false });
    return { telaCheia, travado };
  }

  function desfazer(telaCheia: boolean, travado: boolean) {
    if (travado) soltarTrava();
    if (telaCheia) {
      try { void Promise.resolve(amb?.doc.exitFullscreen?.()).catch(() => undefined); } catch { /* já saiu */ }
    }
    pedimosTelaCheia = false;
  }

  /** Entrada sem tela cheia (ex.: desktop). */
  function continuarSemTelaCheia() { definir({ entrou: true, tentando: false }); }

  /** Desfaz o que `entrar()` fez: destrava a orientação e sai da tela cheia (só a que nós pedimos). */
  function sair() {
    const eraTelaCheia = estado.telaCheia && pedimosTelaCheia;
    const eraTravado = estado.travado;
    definir({ entrou: false, telaCheia: false, travado: false, tentando: false });
    desfazer(eraTelaCheia, eraTravado);
  }

  return {
    getEstado: () => estado,
    assinar(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    entrar, sair, continuarSemTelaCheia,
    destruir() { if (ouvindo && amb) amb.doc.removeEventListener('fullscreenchange', aoMudarTelaCheia); ouvindo = false; ouvintes.clear(); },
  };
}

export type ModoPaisagem = ReturnType<typeof criarModoPaisagem>;

let global: ModoPaisagem | null = null;
/** Instância única do app: o toque no botão (HomePage) e a aba 12C compartilham o mesmo estado. */
export function modoPaisagemGlobal(): ModoPaisagem {
  return (global ??= criarModoPaisagem());
}
