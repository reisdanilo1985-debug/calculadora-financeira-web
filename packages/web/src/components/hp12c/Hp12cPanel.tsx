import * as React from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, Maximize2, Square, X } from 'lucide-react';
import { Calculadora12C, tokensParaTeclas } from '@correcao/core';
import type { ItemAjuda } from '@/lib/ajuda12c/tipos';
import { Button } from '@/components/ui/button';
import { useModoPaisagem } from '@/hooks/useModoPaisagem';
import { MODO_MODAL } from '@/lib/modoPaisagem';
import { hapticoToque } from '@/lib/haptico';
import { Icone12C } from './Icone12C';
import { TECLAS, codigoDoTeclado, rotuloAria, toqueEmBreve, type Tecla } from './teclas';
import { aoClickTecla, aoPointerDownTecla, aoPointerUpTecla, marcarVibDoPointerDown, agendaFimDoToque, movimentoReduzido, CLASSE_TOQUE, HOLD_TOQUE_MS } from './toqueTecla';
import { Visor7seg } from './Visor7seg';
import { AjudaPanel } from './AjudaPanel';

const CHAVE = 'hp12c:estado:v1';

/** Estado salvo SÓ neste aparelho (localStorage); falha de leitura/gravação nunca quebra a tela. */
function carregar(): Calculadora12C {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (bruto) return Calculadora12C.restaurar(bruto);
  } catch { /* estado corrompido ou storage indisponível: começa limpo */ }
  return new Calculadora12C();
}
function guardar(c: Calculadora12C) {
  try { window.localStorage.setItem(CHAVE, c.serializar()); } catch { /* cota/privacidade */ }
}

/** Retrato estreito (celular em pé): aí a grade 10×4 não cabe com teclas de 44 px. */
const RETRATO_ESTREITO = '(orientation: portrait) and (max-width: 699.98px)';
function useRetratoEstreito(): boolean {
  const assinar = React.useCallback((f: () => void) => {
    const mq = window.matchMedia(RETRATO_ESTREITO);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return React.useSyncExternalStore(assinar, () => window.matchMedia(RETRATO_ESTREITO).matches, () => false);
}

/** Desktop / ponteiro fino (ou largura ≥ 1024): a 12C abre centralizada como modal, sem pedir tela cheia. */
function useModoModal(): boolean {
  const assinar = React.useCallback((f: () => void) => {
    const mq = window.matchMedia(MODO_MODAL);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  return React.useSyncExternalStore(assinar, () => window.matchMedia(MODO_MODAL).matches, () => false);
}

function TelaEntrada({ onEntrar, onContinuar, modal }: { onEntrar: () => void; onContinuar: () => void; modal: boolean }) {
  return (
    <section aria-label="Entrada da calculadora 12C" data-hp12c-entrada className="flex-1 flex flex-col items-center justify-center gap-5 px-6 py-12 text-center">
      <div className="rounded-full bg-primary/10 border border-primary/20 p-5 text-primary"><Icone12C className="h-12 w-12" /></div>
      <div className="max-w-sm">
        <h2 className="text-lg font-semibold">Calculadora 12C</h2>
        <p className="text-sm text-muted-foreground mt-1">
          {modal ? 'Calculadora financeira RPN, aberta no centro da tela. Esc ou o X fecham.' : 'Calculadora financeira RPN. Funciona melhor com o celular na horizontal e em tela cheia.'}
        </p>
      </div>
      <Button onClick={modal ? onContinuar : onEntrar} className="min-h-14 h-auto w-full max-w-sm whitespace-normal py-2 text-base">
        <Maximize2 aria-hidden className="mr-2 h-5 w-5" /> {modal ? 'Abrir a calculadora 12C' : 'Entrar em modo 12C (tela cheia)'}
      </Button>
      {!modal && (
        <button type="button" onClick={onContinuar} className="min-h-11 px-3 text-sm text-muted-foreground underline underline-offset-4">
          Continuar sem tela cheia
        </button>
      )}
      <p className="max-w-sm text-xs text-muted-foreground">Emulador independente, não afiliado à Hewlett-Packard.</p>
    </section>
  );
}

function GireOverlay({ onRetrato, onSair, refEl }: { onRetrato: () => void; onSair: () => void; refEl: React.RefObject<HTMLDivElement> }) {
  return (
    <div ref={refEl} role="dialog" aria-modal="true" aria-label="Gire o celular" data-hp12c-gire className="hp-gire">
      <svg viewBox="0 0 64 64" className="hp-gire-icone" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round">
        <rect x="20" y="6" width="24" height="42" rx="4" />
        <path d="M30 42h4" strokeLinecap="round" />
        <path d="M12 56c10 6 30 6 40 0m0 0-1-7m1 7-7 1" strokeLinecap="round" strokeWidth="2.5" />
      </svg>
      <p className="text-xl font-semibold">Gire o celular</p>
      <p className="max-w-xs text-sm text-muted-foreground">A calculadora 12C usa a tela na horizontal. Ao girar, as teclas aparecem sozinhas.</p>
      <Button variant="outline" onClick={onRetrato} className="min-h-11">Usar em pé (com rolagem)</Button>
      <button type="button" onClick={onSair} className="min-h-11 px-3 text-sm text-muted-foreground underline underline-offset-4">Sair da 12C</button>
    </div>
  );
}


/** Grade 10 faixas (legenda, tecla, e colchete nas linhas 2 e 3). ENTER ocupa as teclas das linhas 3 e 4. */
function posicaoTecla(t: Tecla, i: number): React.CSSProperties {
  if (t.alta) return { gridColumn: 6, gridRow: '8 / span 3' };
  const linha = i < 10 ? 0 : i < 20 ? 1 : i < 30 ? 2 : 3;
  const naLinha = linha < 3 ? i % 10 : i - 30; // L4: 9 teclas (ENTER já ocupou a col. 6)
  const col = linha < 3 ? naLinha + 1 : (naLinha < 5 ? naLinha + 1 : naLinha + 2);
  return { gridColumn: col, gridRow: [2, 5, 8, 10][linha] };
}

function Indicador({ id, ligado, children }: { id: string; ligado: boolean; children: React.ReactNode }) {
  return <span data-ind={id} data-on={ligado} className="hp-ind">{children}</span>;
}

/** Aba 12C: entrada (toque → tela cheia + giro), overlay "Gire o celular" e a calculadora em paisagem. */
export function Hp12cPanel({ onSair }: { onSair: () => void }) {
  const modo = useModoPaisagem();
  const retrato = useRetratoEstreito();
  const modal = useModoModal();
  const [emPe, setEmPe] = React.useState(false);
  const [ajuda, setAjudaEstado] = React.useState(false);
  // Esc que FECHA a ajuda não pode virar CLx: a ref só "solta" um tick depois do fechamento
  const ajudaRef = React.useRef(false);
  const setAjuda = React.useCallback((v: boolean) => {
    if (v) ajudaRef.current = true; else window.setTimeout(() => { ajudaRef.current = false; }, 0);
    setAjudaEstado(v);
  }, []);
  const calcRef = React.useRef<Calculadora12C | null>(null);
  if (!calcRef.current) calcRef.current = carregar();
  const [snap, setSnap] = React.useState(() => calcRef.current!.estado());
  const [anuncio, setAnuncio] = React.useState('');
  const contaAnuncio = React.useRef(0);
  const raizRef = React.useRef<HTMLDivElement | null>(null);
  const caixaRef = React.useRef<HTMLDivElement | null>(null);
  const gireRef = React.useRef<HTMLDivElement | null>(null);
  const [toqueId, setToqueId] = React.useState<string | null>(null);
  const toqueTimer = React.useRef(0);
  const [aviso, setAviso] = React.useState<string | null>(null);
  const avisoTimer = React.useRef(0);

  const iniciarToqueVisual = React.useCallback((id: string) => {
    setToqueId(id);
    agendaFimDoToque(toqueTimer, () => setToqueId(null), HOLD_TOQUE_MS);
  }, []);

  const mostrarAviso = React.useCallback((txt: string) => {
    setAviso(txt);
    if (avisoTimer.current) window.clearTimeout(avisoTimer.current);
    avisoTimer.current = window.setTimeout(() => setAviso(null), 1600);
  }, []);

  // "Executar exemplo": a ajuda se recolhe e as teclas são apertadas sozinhas (sem háptico), uma a uma
  const [exec, setExec] = React.useState<{ titulo: string; fase: 'rodando' | 'pronto'; passo: number; total: number } | null>(null);
  const execTimer = React.useRef(0);
  const execAtivo = React.useRef(false);
  const pararExec = React.useCallback((limpar = true) => {
    if (execTimer.current) window.clearTimeout(execTimer.current);
    execTimer.current = 0;
    execAtivo.current = false;
    if (limpar) setExec(null);
  }, []);
  React.useEffect(() => () => pararExec(false), [pararExec]);

  const apertar = React.useCallback((t: Tecla, opts?: { vibrar?: boolean; auto?: boolean }) => {
    if (!opts?.auto && execAtivo.current) pararExec(); // toque/tecla manual interrompe o exemplo
    const calc = calcRef.current!;
    const antes = calc.estado();
    const codigo = antes.g && t.codigoG ? t.codigoG : t.codigo;
    if (opts?.vibrar !== false) hapticoToque();
    if (toqueEmBreve(t, antes.f, antes.g)) mostrarAviso('em breve');
    calc.tecla(codigo);
    guardar(calc);
    setSnap(calc.estado());
  }, [mostrarAviso, pararExec]);

  const executarExemplo = React.useCallback((item: ItemAjuda) => {
    pararExec(false);
    const calc = calcRef.current!;
    if (calc.estado().formatoDecimal !== 'BR') { calc.tecla('ON'); calc.tecla('.'); } // exemplos em formato BR
    const teclas = tokensParaTeclas(item.passos.flatMap((p) => p.teclas)).map((c) => TECLAS.find((t) => t.codigo === c) ?? { id: c, rotulo: c, codigo: c, aria: c, tipo: 'num' as const });
    const total = teclas.length;
    const fim = () => {
      execAtivo.current = false;
      execTimer.current = 0;
      setExec({ titulo: item.titulo, fase: 'pronto', passo: total, total });
    };
    setAjuda(false);
    ajudaRef.current = false; // não estamos fechando com Esc: o exemplo precisa receber o teclado já neste tick
    execAtivo.current = true;
    if (movimentoReduzido()) { // sem animação: aplica tudo de uma vez e vai ao resultado
      for (const t of teclas) apertar(t, { vibrar: false, auto: true });
      fim();
      return;
    }
    setExec({ titulo: item.titulo, fase: 'rodando', passo: 0, total });
    let i = 0;
    const passo = () => {
      if (!execAtivo.current) return;
      if (i >= total) { fim(); return; }
      const t = teclas[i++];
      iniciarToqueVisual(t.id);
      apertar(t, { vibrar: false, auto: true });
      setExec((e) => (e ? { ...e, passo: i } : e));
      execTimer.current = window.setTimeout(passo, /^[0-9.]$/.test(t.codigo) ? 200 : 320);
    };
    execTimer.current = window.setTimeout(passo, 350);
  }, [apertar, iniciarToqueVisual, pararExec, setAjuda]);

  const mostrando = modo.entrou;
  const sairRef = React.useRef<() => void>(() => undefined);
  // Enquanto o pedido de tela cheia/trava está em andamento (ou a trava vingou) o aparelho está girando: sem aviso
  const gire = mostrando && !modal && retrato && !emPe && !modo.tentando && !modo.travado;

  // Enquanto o exemplo roda, Esc (fase de captura) só o interrompe — não depende do tick da ajudaRef.
  React.useEffect(() => {
    if (exec?.fase !== 'rodando') return;
    const aoEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      pararExec();
    };
    window.addEventListener('keydown', aoEsc, true);
    return () => window.removeEventListener('keydown', aoEsc, true);
  }, [exec?.fase, pararExec]);

  // Teclado físico (só com a calculadora à vista e sem a ajuda aberta)
  React.useEffect(() => {
    if (!mostrando || ajuda || gire) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (ajudaRef.current && !execAtivo.current) return;
      // Exemplo em andamento: Esc só o interrompe (nunca vira CLx nem fecha a 12C); qualquer tecla física também o interrompe
      if (execAtivo.current) { pararExec(); if (e.key === 'Escape') { e.preventDefault(); return; } }
      // Modo modal: Esc fecha a calculadora (a ajuda, se aberta, já consumiu o Esc antes); não vira CLx
      if (modal && e.key === 'Escape') { e.preventDefault(); sairRef.current(); return; }
      const alvo = e.target as HTMLElement | null;
      // Enter/Espaço numa tecla focada por Tab ativam ESSA tecla (nativo); não vira ENTER do motor
      // (e em qualquer controle focado — Ajuda, Tela cheia, Sair, botões do aviso — Enter/Espaço ativam o controle)
      if ((e.key === 'Enter' || e.key === ' ') && alvo?.closest?.('button, a[href], [role="button"], input, select, textarea')) return;
      const codigo = codigoDoTeclado(e);
      if (!codigo) return;
      e.preventDefault();
      apertar(TECLAS.find(t => t.codigo === codigo) ?? { id: codigo, rotulo: codigo, codigo, aria: codigo, tipo: 'num' });
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [mostrando, ajuda, gire, modal, apertar, pararExec]);

  // Leitor de tela: anuncia o visor com debounce (não fala a cada tecla)
  React.useEffect(() => {
    const modos = [snap.modo === 'BEG' ? 'pagamentos no início, BEG' : 'pagamentos no fim, END', snap.c ? 'juros compostos na fração, C' : null, `FIX ${snap.fix}`, snap.f ? 'tecla f ativa' : null, snap.g ? 'tecla g ativa' : null].filter(Boolean).join(', ');
    const base = snap.erro ? `Erro ${snap.erro.codigo}: ${snap.erro.mensagem}` : `Visor ${snap.display}`;
    // sufixo invisível alternado: mudança só de modo (mesmo valor) ainda gera novo anúncio
    const texto = `${base}. ${modos}.${(contaAnuncio.current++ % 2) ? '\u200b' : ''}`;
    const id = window.setTimeout(() => setAnuncio(texto), 400);
    return () => window.clearTimeout(id);
  }, [snap]);

  // Fundo inerte (cabeçalho, abas e formulários atrás da calculadora saem da ordem de Tab e do leitor de tela);
  // o foco vai para a calculadora ao entrar e volta ao que estava ao sair.
  React.useEffect(() => {
    if (!mostrando) return;
    const app = document.getElementById('root');
    const anterior = document.activeElement as HTMLElement | null;
    app?.setAttribute('inert', '');
    return () => {
      app?.removeAttribute('inert');
      if (anterior && document.contains(anterior)) anterior.focus?.({ preventScroll: true });
    };
  }, [mostrando]);
  // Com o aviso "Gire o celular" por cima, as teclas ficam inertes e o foco vai para o aviso; ao girar, volta à calculadora
  React.useEffect(() => {
    if (!mostrando) return;
    const caixa = caixaRef.current;
    if (gire) { caixa?.setAttribute('inert', ''); gireRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); }
    else { caixa?.removeAttribute('inert'); raizRef.current?.focus({ preventScroll: true }); }
  }, [mostrando, gire]);

  if (!mostrando) return <TelaEntrada modal={modal} onEntrar={() => { void modo.entrar(); }} onContinuar={modo.continuarSemTelaCheia} />;

  const sair = () => { modo.sair(); setEmPe(false); onSair(); };
  sairRef.current = sair;

  return createPortal(
    <div ref={raizRef} tabIndex={-1} className="hp-raiz" data-hp12c data-modal={modal} data-tela-cheia={modo.telaCheia} onPointerDown={modal ? (e) => { if (e.target === e.currentTarget) sair(); } : undefined} aria-label="Calculadora 12C" role="region">
      <div ref={caixaRef} className="hp-caixa">
        <div className="hp-topo">
          <div className="hp-faixa">
            <div className="hp-visor" data-erro={!!snap.erro}>
              <div className="hp-inds" aria-hidden="true">
                <Indicador id="f" ligado={snap.f}>f</Indicador>
                <Indicador id="g" ligado={snap.g}>g</Indicador>
                <Indicador id="BEGIN" ligado={snap.modo === 'BEG'}>BEGIN</Indicador>
                <Indicador id="C" ligado={snap.c}>C</Indicador>
                <Indicador id="D.MY" ligado={snap.formatoData === 'DMY'}>D.MY</Indicador>
                <span data-ind="FIX" data-on="true" className="hp-ind">FIX {snap.fix}</span>
              </div>
              <div className="hp-valor" data-testid="hp12c-visor">
                <span className="sr-only">{snap.display}</span>
                <Visor7seg texto={snap.display} />
              </div>
            </div>
          </div>
          {exec && (
            <div className="hp-exec" data-hp-exec={exec.fase} role="status">
              <span className="hp-exec-txt">
                {exec.fase === 'rodando' ? `Exemplo: ${exec.passo}/${exec.total}` : 'Exemplo pronto'}
              </span>
              {exec.fase === 'rodando' ? (
                <button type="button" onClick={() => pararExec()} aria-label="Parar o exemplo"><Square aria-hidden className="h-3.5 w-3.5" /> Parar</button>
              ) : (
                <div>
                  <button type="button" onClick={() => { setExec(null); setAjuda(true); }}>Voltar à ajuda</button>
                  <button type="button" onClick={() => setExec(null)} aria-label="Dispensar aviso do exemplo">OK</button>
                </div>
              )}
            </div>
          )}
          <div className="hp-barra">
            <button type="button" className="hp-ico" onClick={() => setAjuda(true)} aria-label="Ajuda da 12C"><HelpCircle aria-hidden className="h-4 w-4" /></button>
            {!modal && !modo.telaCheia && (
              <button type="button" className="hp-ico" onClick={() => { void modo.entrar(); }} aria-label="Tela cheia e girar"><Maximize2 aria-hidden className="h-4 w-4" /></button>
            )}
            <button type="button" className="hp-ico" onClick={sair} aria-label="Sair da 12C"><X aria-hidden className="h-4 w-4" /></button>
          </div>
        </div>
        {aviso && <div className="hp-breve" role="status">{aviso}</div>}
        <div className="hp-teclado-caixa">
        <div className="hp-teclado" role="group" aria-label="Teclado da 12C">
          <div className="hp-legs hp-legs-1">
            {['AMORT', 'INT', 'NPV', 'RND', 'IRR'].map((l) => (
              <span key={l} className="hp-leg hp-leg-f">{l}</span>
            ))}
          </div>
          <div className="hp-colchetes hp-colchetes-2" aria-hidden="true">
            <div className="hp-colchete" data-colchete="BOND" style={{ gridColumn: '1 / 3' }}>
              <span className="hp-colchete-linha" />
              <span className="hp-colchete-nome">BOND</span>
            </div>
            <div className="hp-colchete" data-colchete="DEPRECIATION" style={{ gridColumn: '3 / 6' }}>
              <span className="hp-colchete-linha" />
              <span className="hp-colchete-nome">DEPRECIATION</span>
            </div>
          </div>
          <div className="hp-legs hp-legs-2">
            {['PRICE', 'YTM', 'SL', 'SOYD', 'DB'].map((l, i) => (
              <span key={l} className="hp-leg hp-leg-f" style={{ gridColumn: i + 1 }}>{l}</span>
            ))}
          </div>
          <div className="hp-colchetes hp-colchetes-3" aria-hidden="true">
            <div className="hp-colchete" data-colchete="CLEAR" style={{ gridColumn: '2 / 7' }}>
              <span className="hp-colchete-linha" />
              <span className="hp-colchete-nome">CLEAR</span>
            </div>
          </div>
          <div className="hp-legs hp-legs-3">
            <span className="hp-leg hp-leg-f hp-leg-pr" style={{ gridColumn: 1 }}>P/R</span>
            {['Σ', 'PRGM', 'FIN', 'REG', 'PREFIX'].map((l, i) => (
              <span key={l} className="hp-leg hp-leg-f" style={{ gridColumn: i + 2 }}>{l}</span>
            ))}
          </div>
          <div className="hp-legs hp-legs-4" aria-hidden="true" />
          {TECLAS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              data-tecla={t.id}
              data-tipo={t.tipo}
              aria-label={rotuloAria(t, snap.f, snap.g)}
              aria-pressed={t.tipo === 'f' ? snap.f : t.tipo === 'g' ? snap.g : undefined}
              style={posicaoTecla(t, i)}
              onPointerDown={e => {
                if (!aoPointerDownTecla(e)) return;
                iniciarToqueVisual(t.id);
                // tenta vibrar já no pointerdown; no Chrome Android isso costuma falhar
                // (não conta como ativação) — o pointerup tenta de novo.
                marcarVibDoPointerDown(e.currentTarget, hapticoToque());
                apertar(t, { vibrar: false });
              }}
              onPointerUp={e => { aoPointerUpTecla(e, hapticoToque); }}
              onClick={e => {
                const acao = aoClickTecla(e);
                if (acao === 'ativado') { iniciarToqueVisual(t.id); apertar(t); }
                if (e.detail > 0) e.currentTarget.blur();
              }}
              className={`hp-tecla ${t.alta ? 'hp-alta' : ''} ${toqueId === t.id ? CLASSE_TOQUE : ''}`}
            >
              <span className="hp-tecla-face" aria-hidden>
                {t.alta ? (
                  <>
                    <span className="hp-enter-letras">{'ENTER'.split('').map((c, i) => <span key={i}>{c}</span>)}</span>
                    <span className="hp-leg hp-leg-g">{t.g}</span>
                  </>
                ) : (
                  <>
                    <span className={`hp-rot${t.serif ? ' hp-rot-serif' : ''}`}>{t.id === 'dot' ? (snap.formatoDecimal === 'BR' ? ',' : '.') : t.rotulo}</span>
                    <span className="hp-leg hp-leg-g">{t.g ?? ''}</span>
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
        </div>
      </div>
      <div role="status" aria-live="polite" className="sr-only" data-testid="hp12c-anuncio">{anuncio}</div>
      <AjudaPanel aberto={ajuda} onAberto={(v) => { if (v) pararExec(); setAjuda(v); }} onExecutar={executarExemplo} />
      {gire && <GireOverlay refEl={gireRef} onRetrato={() => setEmPe(true)} onSair={sair} />}
    </div>,
    document.body,
  );
}
