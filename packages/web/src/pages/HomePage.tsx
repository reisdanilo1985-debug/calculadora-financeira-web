import { abaLazy } from '@/components/ui/aba-lazy';
import React, { Suspense, lazy, useState } from 'react';
import { HelpCircle, X, BarChart2, Menu, GitCompare } from 'lucide-react';
import { ABA_INDICES, GRUPOS_NAV, NAV_ITEMS } from '@/lib/navItems';
import { MobileBottomNav, BOTTOM_NAV_HEIGHT } from '@/components/layout/MobileBottomNav';
import { InstallBanner } from '@/components/pwa/InstallBanner';
import { AbaSkeleton, ResultadoSkeleton } from '@/components/ui/aba-skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalculatorResultados } from '@/lib/precarga';
import { CompartilharDialog } from '@/components/results/CompartilharDialog';
import { HistoricoDialog } from '@/components/calculator/HistoricoDialog';
import type { PedidoRestaurar } from '@/components/calculator/CalculatorForm';
import { lerCalculoDoHash, versaoApp, type CalculoDoLink } from '@/lib/compartilhar';
import type { FormSnapshot } from '@/lib/snapshot';
import type { CalculationResult, CompareResult } from '@/lib/api';
import { hapticoToque } from '@/lib/haptico';
import { useToqueTatil } from '@/lib/useToqueTatil';
import { useLevarAoResultado } from '@/hooks/useLevarAoResultado';
import { useArmadilhaFoco } from '@/lib/armadilhaFoco';
import { modoPaisagemGlobal, MODO_MODAL } from '@/lib/modoPaisagem';
import { LiveTickerBar } from '@/components/dashboard/LiveTickerBar';

// Cada aba vira um chunk próprio (carregado ao abrir a aba; o SW pré-carrega todos para uso offline).
const CalculatorForm = abaLazy(() => import('@/components/calculator/CalculatorForm').then(m => ({ default: m.CalculatorForm })));
const ComparadorForm = abaLazy(() => import('@/components/comparador/ComparadorForm').then(m => ({ default: m.ComparadorForm })));
const ComparadorResult = abaLazy(() => import('@/components/comparador/ComparadorResult').then(m => ({ default: m.ComparadorResult })));
const IndexAdmin = abaLazy(() => import('@/components/admin/IndexAdmin').then(m => ({ default: m.IndexAdmin })));
const ExchangePanel = abaLazy(() => import('@/components/exchange/ExchangePanel').then(m => ({ default: m.ExchangePanel })));
const PtaxPanel = abaLazy(() => import('@/components/ptax/PtaxPanel').then(m => ({ default: m.PtaxPanel })));
const WaccPanel = abaLazy(() => import('@/components/wacc/WaccPanel').then(m => ({ default: m.WaccPanel })));
const RetirementPanel = abaLazy(() => import('@/components/retirement/RetirementPanel').then(m => ({ default: m.RetirementPanel })));
const TesourariaPanel = abaLazy(() => import('@/components/tesouraria/TesourariaPanel').then(m => ({ default: m.TesourariaPanel })));
const Hp12cPanel = abaLazy(() => import('@/components/hp12c/Hp12cPanel').then(m => ({ default: m.Hp12cPanel })));
const OptionsPanel = abaLazy(() => import('@/components/options/OptionsPanel').then(m => ({ default: m.OptionsPanel })));

const HELP_STEPS = [
  { step: '1', text: 'Selecione o indexador de correção (CDI, IPCA, Selic…)' },
  { step: '2', text: 'Informe o montante inicial e o período (ou use os atalhos YTD / 12M / 24M)' },
  { step: '3', text: 'Escolha a base de cálculo: 252 d.u., 360 ou 365 d.c.' },
  { step: '4', text: 'Opcionalmente configure spread ou amortizações' },
  { step: '5', text: 'Para períodos futuros, informe premissas dos índices' },
  { step: '6', text: 'Clique em "Calcular Correção" para ver o resultado' },
];

const INDEX_REFS = [
  { label: 'CDI', desc: 'Série 12 · 252 d.u.', color: 'text-blue-400' },
  { label: 'IPCA', desc: 'Série 433 · Mensal', color: 'text-emerald-400' },
  { label: 'IGP-M', desc: 'Série 28655 · Mensal', color: 'text-violet-400' },
  { label: 'INCC', desc: 'Série 192 · Mensal', color: 'text-orange-400' },
  { label: 'INPC', desc: 'Série 188 · Mensal', color: 'text-sky-400' },
  { label: 'Selic', desc: 'Série 11 · 252 d.u.', color: 'text-cyan-400' },
  { label: 'SOFR', desc: 'FRED · ACT/360', color: 'text-rose-400' },
];

/** Título (h1 e document.title) de cada aba do terminal. */
const TITULOS_ABA: Record<string, string> = {
  calculadora: 'Calculadora de correção',
  comparador: 'Comparador de cenários',
  cambio: 'Câmbio e conversor',
  ptax: 'PTAX oficial do BCB',
  tesouraria: 'Tesouraria',
  contabil: 'Contábil e débitos',
  opcoes: 'Opções e estratégias',
  wacc: 'WACC',
  aposentadoria: 'Aposentadoria',
  indices: 'Índices e administração',
  hp12c: 'Calculadora 12C',
};

function EmptyResultsPanel({ onHelp }: { onHelp: () => void }) {
  return (
    <div data-vazio className="h-full hidden lg:flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
      <div className="rounded-full bg-primary/10 border border-primary/20 p-5">
        <BarChart2 className="h-10 w-10 text-primary" />
      </div>
      <div>
        <p className="text-base font-medium text-foreground/80">Nenhum cálculo realizado</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
          Preencha os parâmetros e clique em{' '}
          <span className="text-primary font-medium">Calcular Correção</span> para ver os resultados aqui.
        </p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2 w-full max-w-sm">
        {INDEX_REFS.map(idx => (
          <div key={idx.label} className="rounded border border-border bg-card/60 px-3 py-2 card-hover cursor-default">
            <div className={`font-semibold text-sm tabular-nums ${idx.color}`}>{idx.label}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{idx.desc}</div>
          </div>
        ))}
      </div>
      <button
        onClick={onHelp}
        className="botao-tatil botao-tatil--suave text-xs flex items-center gap-1 min-h-11 px-3"
      >
        <HelpCircle className="h-3.5 w-3.5" />
        Ver instruções de uso
      </button>
    </div>
  );
}

function HelpPopover({ onClose }: { onClose: () => void }) {
  return (
    <div role="dialog" data-nao-modal aria-label="Como usar" className="absolute top-12 right-4 z-50 w-[calc(100vw-2rem)] max-w-xs rounded-lg border border-border bg-popover shadow-xl animate-fade-in">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <span className="text-sm font-semibold text-foreground">Como usar</span>
        <button onClick={onClose} aria-label="Fechar instruções" className="botao-tatil botao-tatil--suave h-11 w-11 flex items-center justify-center">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="p-4 space-y-2.5">
        {HELP_STEPS.map(({ step, text }) => (
          <div key={step} className="flex gap-3 text-sm">
            <span className="shrink-0 h-5 w-5 rounded-full bg-primary/15 text-primary text-xs font-bold flex items-center justify-center">
              {step}
            </span>
            <span className="text-muted-foreground">{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface HomePageProps {
  /** Aba inicial vinda da rota (#/app/:tab). */
  initialTab?: string;
}

export function HomePage({ initialTab }: HomePageProps) {
  useToqueTatil();
  const [result, setResult] = useState<CalculationResult | null>(null);
  /** Entradas e hora do cálculo exibido (memorial e compartilhamento). */
  const [origem, setOrigem] = useState<{ snapshot: FormSnapshot; calculadoEm: Date } | null>(null);
  const [obsoleto, setObsoleto] = useState(false);
  const [calculando, setCalculando] = useState(false);
  const [pedido, setPedido] = useState<PedidoRestaurar | null>(null);
  // Link de compartilhamento lido UMA vez, antes de o hash ser normalizado pelo efeito abaixo
  const [linkInicial] = useState<CalculoDoLink | null>(() => lerCalculoDoHash(window.location.hash));
  const [avisoLink, setAvisoLink] = useState<string | null>(null);
  const restaurar = React.useCallback((snapshot: FormSnapshot, calcular: boolean) => {
    setActiveTab('calculadora');
    setPedido(p => ({ id: (p?.id ?? 0) + 1, snapshot, calcular }));
  }, []);
  const abrirLink = React.useCallback((l: CalculoDoLink) => {
    // Só PREENCHE: nada é enviado à API até o usuário revisar e tocar em Calcular
    restaurar(l.snapshot, false);
    // tira as entradas do endereço/histórico de navegação
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/app/calculadora');
    setAvisoLink(l.versao && l.versao !== versaoApp()
      ? `Entradas carregadas por link (criado na versão ${l.versao}; esta é a ${versaoApp()}). Revise e toque em Calcular.`
      : 'Entradas carregadas por link. Revise e toque em Calcular.');
  }, [restaurar]);
  React.useEffect(() => {
    if (linkInicial) abrirLink(linkInicial);
    const aoMudarHash = () => { const l = lerCalculoDoHash(window.location.hash); if (l) abrirLink(l); };
    window.addEventListener('hashchange', aoMudarHash);
    return () => window.removeEventListener('hashchange', aoMudarHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);
  const comparacaoRef = useLevarAoResultado<HTMLDivElement>(compareResult);
  const [activeTab, setActiveTab] = useState(initialTab ?? 'calculadora');
  const [showHelp, setShowHelp] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const gavetaRef = React.useRef<HTMLDivElement | null>(null);
  useArmadilhaFoco(mobileMenuOpen, gavetaRef);

  // Reage a navegação externa (ex.: link do rodapé da landing muda o hash)
  React.useEffect(() => {
    if (initialTab && initialTab !== activeTab) {
      setActiveTab(initialTab);
      setMobileMenuOpen(false); // ex.: "voltar" do Android com o menu aberto
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab]);

  // Mantém o hash sincronizado com a aba ativa (deep-linking).
  // Atribuir ao hash cria uma entrada no histórico: o "voltar" (Android / navegador)
  // retorna à aba anterior via hashchange → App → initialTab, em vez de sair do app.
  React.useEffect(() => {
    const target = `#/app/${activeTab}`;
    if (window.location.hash !== target) {
      window.location.hash = target;
    }
  }, [activeTab]);

  React.useEffect(() => {
    document.title = `${TITULOS_ABA[activeTab] ?? 'Terminal'} · Correção Financeira`;
  }, [activeTab]);

  const goTab = (key: string) => {
    // O toque no botão da 12C é o gesto que a tela cheia e a trava de orientação exigem
    // No desktop (ponteiro fino ou ≥ 1024 px) a 12C abre como modal, sem tela cheia nem trava de giro
    if (key === 'hp12c') {
      if (window.matchMedia(MODO_MODAL).matches) modoPaisagemGlobal().continuarSemTelaCheia();
      else void modoPaisagemGlobal().entrar();
    }
    setActiveTab(key);
    setMobileMenuOpen(false);
  };
  const activeLabel = NAV_ITEMS.find(i => i.key === activeTab)?.label ?? (activeTab === ABA_INDICES ? 'Índices' : '');

  const handleResult = (r: CalculationResult, snapshot: FormSnapshot) => {
    setResult(r);
    setOrigem({ snapshot, calculadoEm: new Date() });
    hapticoToque(); // detente curto na ENTREGA do resultado (não no toque; erro tem padrão próprio)
  };
  const resultadoRef = React.useRef<HTMLDivElement | null>(null);

  // Depois de calcular, leva o resultado à vista (e o foco, p/ leitores de tela).
  // Respeita prefers-reduced-motion; scroll-mt abre espaço para o cabeçalho fixo.
  React.useEffect(() => {
    if (!result) return;
    const el = resultadoRef.current;
    if (!el) return;
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const id = window.requestAnimationFrame(() => {
      el.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth', block: 'start' });
      el.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [result]);

  return (
    <div className="min-h-screen flex flex-col relative">
      {/* ── Background Decorativo ── */}
      <a
        href="#conteudo"
        onClick={e => { e.preventDefault(); document.getElementById('conteudo')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground"
      >
        Ir para o conteúdo
      </a>


      {/* ── Cabeçalho Fixo: Cotações + Navbar ── */}
      <div data-vidro-cabecalho className="vidro fixed top-0 left-0 right-0 z-50 border-b" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        {/* ── Cotações em Tempo Real (global) ── */}
        <LiveTickerBar />
      
        {/* ── Navbar Global ── */}
        <header>
        <div className="max-w-[1600px] mx-auto h-12 md:h-16 flex items-center justify-between px-4 sm:px-6">
          <a href="#/" aria-label="Correção Financeira" className="flex items-center gap-2.5 hover:opacity-80 transition-opacity min-w-0 min-h-11 md:shrink-0 md:mr-3">
            <span aria-hidden="true" className="marca-logo" />
            <span className="font-semibold text-sm sm:text-base md:hidden min-[1160px]:inline min-[1160px]:uppercase min-[1160px]:text-sm min-[1160px]:tracking-[0.06em] text-foreground truncate">Correção Financeira</span>
          </a>

          {/* Navbar desktop (data-driven) */}
          <nav aria-label="Seções" className="nav-secoes hidden md:flex items-center min-w-0 py-1">
            {GRUPOS_NAV.map(({ grupo, itens }) => (
              <div key={grupo} role="group" aria-label={grupo} className="nav-grupo">
                {itens.map(item => (
                  <button
                    key={item.key}
                    onClick={() => goTab(item.key)}
                    aria-current={activeTab === item.key ? 'page' : undefined}
                    className="botao-tatil botao-tatil--suave botao-tatil--nav font-medium whitespace-nowrap h-9 shrink-0"
                  >
                    {/* 768 a 1023 px: rótulo curto à vista, nome completo para leitores de tela */}
                    <span aria-hidden="true" className="lg:hidden">{item.short}</span>
                    <span className="sr-only lg:not-sr-only">{item.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          {/* Mobile: seção atual + botão de menu */}
          <div className="flex items-center gap-2 md:hidden">
            <span className="hidden min-[360px]:inline text-xs font-semibold text-primary max-w-[140px] truncate">{activeLabel}</span>
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              aria-haspopup="dialog"
              className="botao-tatil botao-tatil--suave h-11 w-11 flex items-center justify-center text-foreground"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>
      </div>

      {/* ── Drawer de navegação mobile ── */}
      {mobileMenuOpen && (
        <div ref={gavetaRef} className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Menu de seções" onKeyDown={e => { if (e.key === 'Escape') setMobileMenuOpen(false); }}>
          <div
            className="absolute inset-0 bg-black/55 animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="Todas as seções"
            className="absolute right-0 top-0 bottom-0 w-[78%] max-w-xs vidro-modal border-l flex flex-col animate-slide-in-right"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex items-center justify-between px-4 h-16 border-b border-white/5">
              <span className="flex items-center gap-2 font-bold text-foreground">
                <span aria-hidden="true" className="marca-logo" /> Menu
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                autoFocus
                className="botao-tatil botao-tatil--suave h-11 w-11 flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-2">
              {GRUPOS_NAV.map(({ grupo, itens }) => (
                <div key={grupo} role="group" aria-label={grupo}>
                  <p aria-hidden="true" className="lbl px-5 pt-4 pb-1 text-muted-foreground">{grupo}</p>
                  {itens.map(item => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => goTab(item.key)}
                    aria-current={active ? 'page' : undefined}
                    className="gaveta-item botao-tatil botao-tatil--plano w-full flex items-center gap-3 px-5 py-3.5 text-left"
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="text-[15px] font-medium">{item.label}</span>
                  </button>
                );
                  })}
                </div>
              ))}
            </div>
          </nav>
        </div>
      )}

      {/* ── Espaçador do cabeçalho fixo (ticker 32px + navbar 64px + safe-area) ── */}
      <div className="shrink-0 h-[calc(80px+env(safe-area-inset-top))] md:h-[calc(96px+env(safe-area-inset-top))]" />

      {/* ── Convite de instalação (só celular, fora do modo instalado) ── */}
      <InstallBanner />

      <main id="conteudo" tabIndex={-1} className="flex-1 flex flex-col relative z-10 outline-none">
          <h1 className="sr-only">{TITULOS_ABA[activeTab] ?? activeLabel}</h1>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            
            {/* Tab: Calculadora */}
            <TabsContent value="calculadora" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-[400px_1fr] max-w-[1600px] mx-auto w-full">
                <aside className="border-r border-border overflow-y-auto bg-transparent relative">
                  <div className="p-5 relative">
                    <div className="absolute top-5 right-5 z-10">
                      <button
                        onClick={() => setShowHelp(v => !v)}
                        title="Como usar"
                        aria-label="Como usar"
                        aria-expanded={showHelp}
                        className="botao-tatil botao-tatil--suave h-11 w-11 flex items-center justify-center"
                      >
                        <HelpCircle className="h-4 w-4" />
                      </button>
                      {showHelp && <HelpPopover onClose={() => setShowHelp(false)} />}
                    </div>
                    <Suspense fallback={<AbaSkeleton />}>{avisoLink && (
                      // mr-14: espaço do botão "Como usar" (absoluto, no canto)
                      <div role="status" data-testid="aviso-link" className="painel mb-3 mr-14 flex items-start justify-between gap-2 p-3 text-sm">
                        <span>{avisoLink}</span>
                        <button type="button" onClick={() => setAvisoLink(null)} className="botao-tatil botao-tatil--suave lbl shrink-0 min-h-11 px-3" aria-label="Dispensar aviso">Ok</button>
                      </div>
                    )}
                    <CalculatorForm
                      onResult={handleResult}
                      onClear={() => { setResult(null); setOrigem(null); setObsoleto(false); }}
                      onObsoleto={setObsoleto}
                      onCalculando={setCalculando}
                      restaurar={pedido}
                      acaoHistorico={<HistoricoDialog onReabrir={s => restaurar(s, true)} onDuplicar={s => restaurar(s, false)} />}
                    /></Suspense>
                  </div>
                </aside>

                <section className="overflow-y-auto bg-transparent relative">
                  {calculando && !result && <ResultadoSkeleton />}
                  {result ? (
                    <div
                      key={origem?.calculadoEm.getTime()}
                      ref={resultadoRef}
                      tabIndex={-1}
                      data-resultado
                      aria-label="Resultado do cálculo"
                      className={`p-6 space-y-6 scroll-mt-44 outline-none transition-opacity duration-150 ${calculando ? 'opacity-60' : ''}`}
                    >
                      {obsoleto && (
                        <div role="status" data-testid="resultado-obsoleto" className="painel p-3 text-sm text-erro border-erro-borda">
                          Resultado desatualizado: as entradas mudaram depois deste cálculo. Calcule de novo para exportar ou compartilhar.
                        </div>
                      )}
                      <Suspense fallback={<AbaSkeleton />}>
                        <CalculatorResultados
                          result={result}
                          calculadoEm={origem?.calculadoEm}
                          snapshot={origem?.snapshot}
                          obsoleto={obsoleto}
                          acoes={origem && !obsoleto ? <div className="flex flex-wrap gap-2"><CompartilharDialog result={result} snapshot={origem.snapshot} /></div> : undefined}
                        />
                      </Suspense>
                    </div>
                  ) : (
                    <EmptyResultsPanel onHelp={() => setShowHelp(true)} />
                  )}
                </section>
              </div>
            </TabsContent>

            {/* Tab: Comparador */}
            <TabsContent value="comparador" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-[400px_1fr] max-w-[1600px] mx-auto w-full">
                <aside className="border-r border-border overflow-y-auto bg-transparent relative">
                  <div className="p-5">
                    <Suspense fallback={<AbaSkeleton />}><ComparadorForm onResult={setCompareResult} /></Suspense>
                  </div>
                </aside>
                <section className="overflow-y-auto bg-transparent relative">
                  {compareResult ? (
                    <div ref={comparacaoRef} className="p-6 space-y-6 animate-slide-in-right scroll-mt-28">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-semibold">Comparação de Cenários</h2>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {compareResult.scenarios.filter(s => !s.error).length} cenários calculados
                            · Montante base: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(compareResult.initialAmount)}
                          </p>
                        </div>
                      </div>
                      <Suspense fallback={<AbaSkeleton />}><ComparadorResult result={compareResult} /></Suspense>
                    </div>
                  ) : (
                    <div data-vazio className="h-full hidden lg:flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
                      <div className="rounded-full bg-primary/10 border border-primary/20 p-5">
                        <GitCompare className="h-10 w-10 text-primary" />
                      </div>
                      <div>
                        <p className="text-base font-medium text-foreground/80">Nenhuma comparação realizada</p>
                        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                          Configure os cenários e clique em{' '}
                          <span className="text-primary font-medium">Comparar Cenários</span>.
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              </div>
            </TabsContent>

            {/* Tab: Índices */}
            <TabsContent value="indices" className="m-0 p-6 max-w-[1600px] mx-auto w-full">
              <Suspense fallback={<AbaSkeleton />}><IndexAdmin /></Suspense>
            </TabsContent>

            {/* Tab: Câmbio */}
            <TabsContent value="cambio" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><ExchangePanel /></Suspense>
            </TabsContent>

            {/* Tab: PTAX Oficial */}
            <TabsContent value="ptax" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><PtaxPanel /></Suspense>
            </TabsContent>

            {/* Tab: Tesouraria */}
            <TabsContent value="tesouraria" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><TesourariaPanel /></Suspense>
            </TabsContent>

            {/* Tab: Contábil e débitos (mesma tela de cálculos, outro catálogo) */}
            <TabsContent value="contabil" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><TesourariaPanel key="contabil" area="contabil" /></Suspense>
            </TabsContent>

            {/* Tab: Opções */}
            <TabsContent value="opcoes" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><OptionsPanel /></Suspense>
            </TabsContent>

            {/* Tab: HP 12C (entrada → tela cheia + paisagem) */}
            <TabsContent value="hp12c" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><Hp12cPanel onSair={() => goTab('calculadora')} /></Suspense>
            </TabsContent>

            {/* Tab: WACC */}
            <TabsContent value="wacc" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><WaccPanel /></Suspense>
            </TabsContent>

            {/* Tab: Aposentadoria */}
            <TabsContent value="aposentadoria" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <Suspense fallback={<AbaSkeleton />}><RetirementPanel /></Suspense>
            </TabsContent>

          </Tabs>
        </main>

      <footer className="border-t border-border py-4 text-center bg-card relative z-10">
        <p className="text-xs text-muted-foreground">
          CDI · Selic · IPCA · IGP-M · INCC via{' '}
          <span className="text-primary font-medium">BCB SGS</span>
          {' · '}SOFR via <span className="text-primary font-medium">FRED</span>
        </p>
        <button type="button" onClick={() => goTab(ABA_INDICES)} className="mt-1 min-h-11 px-3 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
          Data do último dado de cada índice
        </button>
      </footer>

      {/* ── Barra de abas inferior (só celular) + espaçador para o conteúdo não ficar atrás dela ── */}
      <div className="md:hidden shrink-0" style={{ height: `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))` }} />
      <MobileBottomNav activeTab={activeTab} onSelect={goTab} onMore={() => setMobileMenuOpen(true)} />
    </div>
  );
}
