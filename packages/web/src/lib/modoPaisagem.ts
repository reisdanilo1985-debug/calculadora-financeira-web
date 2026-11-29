/**
 * Modo paisagem da aba 12C: tela cheia + trava de orientação, com saída limpa.
 *
 * Regras (Etapa 12):
 *  - `entrar()` DEVE ser chamado dentro de um gesto do usuário (toque): `requestFullscreen()` é
 *    disparado de forma síncrona, antes de qualquer `await`; o `lock('landscape')` vem depois, quando
 *    a tela cheia já foi concedida (exigência do Chrome/Android).
 *  - Qualquer falha (API ausente, NotSupportedError, SecurityError, promessa rejeitada) é engolida:
 *    o resultado diz o que funcionou, e a UI cai no aviso "Gire o celular".
 *  - Cada tentativa tem um identificador: resposta tardia de uma tentativa antiga (ou de uma tentativa
 *    interrompida por `sair()`/saída do sistema) é descartada. Variante prefixada (WebKit): lê
 *    `webkitFullscreenElement`, ouve `webkitfullscreenchange` e sai por `webkitExitFullscreen`.
 *  - Sair por gesto do sistema (Esc/voltar) NÃO reentra sozinho; `sair()` só desfaz o que `entrar()` fez.
 * Dependências injetáveis (`AmbienteModo`) para testar com mocks (o projeto roda vitest em Node).
 */
export interface AmbienteModo {
  doc: {
    documentElement: { requestFullscreen?: () => Promise<void>; webkitRequestFullscreen?: () => unknown };
    fullscreenElement?: unknown;
    webkitFullscreenElement?: unknown;
    exitFullscreen?: () => Promise<void>;
    webkitExitFullscreen?: () => unknown;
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
  let tentativa = 0;
  let saiuNaTentativa = false;

  const definir = (p: Partial<EstadoModo>) => {
    const novo = { ...estado, ...p };
    if (novo.entrou === estado.entrou && novo.telaCheia === estado.telaCheia && novo.travado === estado.travado && novo.tentando === estado.tentando) return;
    estado = novo;
    ouvintes.forEach(f => f());
  };
  const soltarTrava = () => { try { amb?.orientacao?.unlock?.(); } catch { /* sem trava ativa */ } };
  const elementoTelaCheia = () => amb?.doc.fullscreenElement ?? amb?.doc.webkitFullscreenElement ?? null;
  const sairDaTelaCheia = () => {
    try {
      const d = amb?.doc;
      const r = d?.exitFullscreen ? d.exitFullscreen() : d?.webkitExitFullscreen?.();
      void Promise.resolve(r).catch(() => undefined);
    } catch { /* já saiu */ }
  };

  // Esc / "voltar" do sistema: a tela cheia some sem passar por sair(); a aba segue funcional, sem reentrada.
  // Se isso acontece DURANTE a tentativa (promessas pendentes), anota: o fim da tentativa não pode "ressuscitar" a tela cheia.
  const aoMudarTelaCheia = () => {
    if (elementoTelaCheia()) return;
    if (estado.tentando) saiuNaTentativa = true;
    if (estado.telaCheia || estado.travado) { soltarTrava(); pedimosTelaCheia = false; definir({ telaCheia: false, travado: false }); }
  };
  const EVENTOS = ['fullscreenchange', 'webkitfullscreenchange'];
  const ouvir = () => {
    if (ouvindo || !amb) return;
    EVENTOS.forEach(e => amb.doc.addEventListener(e, aoMudarTelaCheia));
    ouvindo = true;
  };

  /** Toque de entrada. Devolve o que funcionou; nunca rejeita. */
  async function entrar(): Promise<ResultadoEntrada> {
    const minha = ++tentativa;
    saiuNaTentativa = false;
    definir({ entrou: true, tentando: true });
    if (!amb) { definir({ tentando: false }); return { telaCheia: false, travado: false }; }
    ouvir();
    const atual = () => minha === tentativa;
    let pediu = false;
    try {
      const el = amb.doc.documentElement;
      // síncrono, dentro do gesto
      const p = el.requestFullscreen ? el.requestFullscreen() : (el.webkitRequestFullscreen?.(), undefined);
      pediu = !!(el.requestFullscreen || el.webkitRequestFullscreen);
      if (p && typeof (p as Promise<void>).then === 'function') await p;
    } catch { pediu = false; }
    // variante padrão: só conta se há elemento em tela cheia agora; prefixada: o evento corrige depois
    const usouPadrao = !!amb.doc.documentElement.requestFullscreen;
    let telaCheia = pediu && !saiuNaTentativa && (!usouPadrao || !!elementoTelaCheia());
    let travado = false;
    if (!saiuNaTentativa) {
      try {
        if (amb.orientacao?.lock) { await amb.orientacao.lock('landscape'); travado = true; }
      } catch { travado = false; }
    }
    // Saiu (sair()) ou o sistema tirou a tela cheia enquanto as promessas corriam: desfaz o que acabou de conseguir
    if (!estado.entrou) { desfazer(telaCheia, travado); return { telaCheia: false, travado: false }; }
    // Outra tentativa assumiu: ela decide o estado; só devolve o que desfaz desta
    if (!atual()) { if (travado && !estado.travado) soltarTrava(); return { telaCheia: false, travado: false }; }
    if (saiuNaTentativa || (telaCheia && usouPadrao && !elementoTelaCheia())) {
      if (travado) soltarTrava();
      telaCheia = false; travado = false;
    }
    pedimosTelaCheia = telaCheia;
    definir({ telaCheia, travado, tentando: false });
    return { telaCheia, travado };
  }

  function desfazer(telaCheia: boolean, travado: boolean) {
    if (travado) soltarTrava();
    if (telaCheia) sairDaTelaCheia();
    pedimosTelaCheia = false;
  }

  /** Entrada sem tela cheia (ex.: desktop). */
  function continuarSemTelaCheia() { definir({ entrou: true, tentando: false }); }

  /** Desfaz o que `entrar()` fez: destrava a orientação e sai da tela cheia (só a que nós pedimos). */
  function sair() {
    const eraTelaCheia = estado.telaCheia && pedimosTelaCheia;
    const eraTravado = estado.travado;
    tentativa++; // invalida qualquer tentativa em andamento
    definir({ entrou: false, telaCheia: false, travado: false, tentando: false });
    desfazer(eraTelaCheia, eraTravado);
  }

  return {
    getEstado: () => estado,
    assinar(f: () => void) { ouvintes.add(f); return () => { ouvintes.delete(f); }; },
    entrar, sair, continuarSemTelaCheia,
    destruir() { if (ouvindo && amb) EVENTOS.forEach(e => amb.doc.removeEventListener(e, aoMudarTelaCheia)); ouvindo = false; ouvintes.clear(); },
  };
}

export type ModoPaisagem = ReturnType<typeof criarModoPaisagem>;

let global: ModoPaisagem | null = null;
/** Instância única do app: o toque no botão (HomePage) e a aba 12C compartilham o mesmo estado. */
export function modoPaisagemGlobal(): ModoPaisagem {
  return (global ??= criarModoPaisagem());
}

/** Desktop / ponteiro fino (ou largura ≥ 1024 px): a 12C abre centralizada como modal, sem tela cheia. */
export const MODO_MODAL = '(pointer: fine), (min-width: 1024px)';
