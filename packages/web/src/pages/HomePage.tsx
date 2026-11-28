import React, { useState } from 'react';
import { BarChart3, TrendingUp, HelpCircle, X, BarChart2, Menu, GitCompare } from 'lucide-react';
import { NAV_ITEMS } from '@/lib/navItems';
import { MobileBottomNav, BOTTOM_NAV_HEIGHT } from '@/components/layout/MobileBottomNav';
import { InstallBanner } from '@/components/pwa/InstallBanner';
import { CalculatorForm } from '@/components/calculator/CalculatorForm';
import { ResultsSummary } from '@/components/results/ResultsSummary';
import { EvolutionChart } from '@/components/results/EvolutionChart';
import { MemoryTable } from '@/components/results/MemoryTable';
import { ExportButtons } from '@/components/results/ExportButtons';
import { FullFlowTable } from '@/components/results/FullFlowTable';
import { ComparadorForm } from '@/components/comparador/ComparadorForm';
import { ComparadorResult } from '@/components/comparador/ComparadorResult';
import { IndexAdmin } from '@/components/admin/IndexAdmin';
import { ExchangePanel } from '@/components/exchange/ExchangePanel';
import { PtaxPanel } from '@/components/ptax/PtaxPanel';
import { WaccPanel } from '@/components/wacc/WaccPanel';
import { RetirementPanel } from '@/components/retirement/RetirementPanel';
import { TesourariaPanel } from '@/components/tesouraria/TesourariaPanel';
import { OptionsPanel } from '@/components/options/OptionsPanel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalculationResult, CompareResult } from '@/lib/api';
import { LiveTickerBar } from '@/components/dashboard/LiveTickerBar';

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
  { label: 'IGP-M', desc: 'Série 189 · Mensal', color: 'text-violet-400' },
  { label: 'INCC', desc: 'Série 192 · Mensal', color: 'text-orange-400' },
  { label: 'Selic', desc: 'Série 1178 · 252 d.u.', color: 'text-cyan-400' },
  { label: 'SOFR', desc: 'FRED · ACT/360', color: 'text-rose-400' },
];

/** Título (h1 e document.title) de cada aba do terminal. */
const TITULOS_ABA: Record<string, string> = {
  calculadora: 'Calculadora de correção',
  comparador: 'Comparador de cenários',
  cambio: 'Câmbio e conversor',
  ptax: 'PTAX oficial do BCB',
  tesouraria: 'Tesouraria',
  opcoes: 'Opções e estratégias',
  wacc: 'WACC',
  aposentadoria: 'Aposentadoria',
  indices: 'Índices e administração',
};

function EmptyResultsPanel({ onHelp }: { onHelp: () => void }) {
  return (
    <div className="h-full flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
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
        className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors min-h-11 px-3"
      >
        <HelpCircle className="h-3.5 w-3.5" />
        Ver instruções de uso
      </button>
    </div>
  );
}

function HelpPopover({ onClose }: { onClose: () => void }) {
  return (
    <div role="dialog" aria-label="Como usar" className="absolute top-12 right-4 z-50 w-[calc(100vw-2rem)] max-w-xs rounded-lg border border-border bg-popover shadow-xl animate-fade-in">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <span className="text-sm font-semibold text-foreground">Como usar</span>
        <button onClick={onClose} aria-label="Fechar instruções" className="text-muted-foreground hover:text-foreground h-11 w-11 -m-3 flex items-center justify-center">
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
  const [result, setResult] = useState<CalculationResult | null>(null);
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);
  const [activeTab, setActiveTab] = useState(initialTab ?? 'calculadora');
  const [showHelp, setShowHelp] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    setActiveTab(key);
    setMobileMenuOpen(false);
  };
  const activeLabel = NAV_ITEMS.find(i => i.key === activeTab)?.label ?? '';

  const handleResult = (r: CalculationResult) => {
    setResult(r);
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
    <div className="min-h-screen bg-background flex flex-col relative">
      {/* ── Background Decorativo ── */}
      <a
        href="#conteudo"
        onClick={e => { e.preventDefault(); document.getElementById('conteudo')?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground"
      >
        Ir para o conteúdo
      </a>
      <div className="fixed top-0 right-1/4 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[120px] pointer-events-none mix-blend-screen" />
      <div className="fixed bottom-[-10%] left-[-10%] w-[600px] h-[600px] bg-secondary/20 rounded-full blur-[120px] pointer-events-none mix-blend-screen" />


      {/* ── Cabeçalho Fixo: Cotações + Navbar ── */}
      <div className="fixed top-0 left-0 right-0 z-50 bg-background" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        {/* ── Cotações em Tempo Real (global) ── */}
        <LiveTickerBar />
      
        {/* ── Navbar Global ── */}
        <header className="border-b border-white/5 bg-background/80 backdrop-blur-xl">
        <div className="max-w-[1600px] mx-auto h-12 md:h-16 flex items-center justify-between px-4 sm:px-6">
          <a href="#/" className="flex items-center gap-2.5 hover:opacity-80 transition-opacity min-w-0 min-h-11">
            <TrendingUp className="h-5 w-5 text-primary shrink-0" />
            <span className="font-bold text-base sm:text-lg text-foreground tracking-tight truncate">Correção Financeira</span>
          </a>

          {/* Navbar desktop (data-driven) */}
          <nav aria-label="Seções" className="hidden md:flex items-center gap-5 lg:gap-7">
            {NAV_ITEMS.map(item => (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                aria-current={activeTab === item.key ? 'page' : undefined}
                className={`text-sm font-medium transition-colors whitespace-nowrap ${activeTab === item.key ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Mobile: seção atual + botão de menu */}
          <div className="flex items-center gap-2 md:hidden">
            <span className="text-xs font-semibold text-primary max-w-[140px] truncate">{activeLabel}</span>
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
              aria-haspopup="dialog"
              className="h-11 w-11 flex items-center justify-center rounded-lg border border-white/10 bg-white/5 text-foreground active:scale-95 transition-transform"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>
      </div>

      {/* ── Drawer de navegação mobile ── */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="Menu de seções" onKeyDown={e => { if (e.key === 'Escape') setMobileMenuOpen(false); }}>
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />
          <nav
            aria-label="Todas as seções"
            className="absolute right-0 top-0 bottom-0 w-[78%] max-w-xs bg-card border-l border-white/10 shadow-2xl flex flex-col animate-slide-in-right"
            style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex items-center justify-between px-4 h-16 border-b border-white/5">
              <span className="flex items-center gap-2 font-bold text-foreground">
                <TrendingUp className="h-5 w-5 text-primary" /> Menu
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                autoFocus
                className="h-11 w-11 flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-2">
              {NAV_ITEMS.map(item => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => goTab(item.key)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 px-5 py-3.5 text-left transition-colors ${
                      active ? 'text-primary bg-primary/10 border-l-2 border-primary' : 'text-foreground/80 hover:bg-white/5 border-l-2 border-transparent'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="text-[15px] font-medium">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      {/* ── Espaçador do cabeçalho fixo (ticker 32px + navbar 64px + safe-area) ── */}
      <div className="shrink-0 h-[calc(80px+env(safe-area-inset-top))] md:h-[calc(96px+env(safe-area-inset-top))]" />

      {/* ── Convite de instalação (só celular, fora do modo instalado) ── */}
      <InstallBanner />

      <main id="conteudo" tabIndex={-1} className="flex-1 flex flex-col relative z-10 bg-black/20 outline-none">
          <h1 className="sr-only">{TITULOS_ABA[activeTab] ?? activeLabel}</h1>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            
            {/* Tab: Calculadora */}
            <TabsContent value="calculadora" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-[400px_1fr] max-w-[1600px] mx-auto w-full">
                <aside className="border-r border-white/5 overflow-y-auto bg-card/20 backdrop-blur-sm relative glass-panel mb-0 rounded-none border-y-0 border-l-0">
                  <div className="p-5 relative">
                    <div className="absolute top-5 right-5 z-10">
                      <button
                        onClick={() => setShowHelp(v => !v)}
                        title="Como usar"
                        aria-label="Como usar"
                        aria-expanded={showHelp}
                        className="text-muted-foreground hover:text-primary h-11 w-11 -m-2 flex items-center justify-center rounded transition-colors"
                      >
                        <HelpCircle className="h-4 w-4" />
                      </button>
                      {showHelp && <HelpPopover onClose={() => setShowHelp(false)} />}
                    </div>
                    <CalculatorForm onResult={handleResult} onClear={() => setResult(null)} />
                  </div>
                </aside>

                <section className="overflow-y-auto bg-transparent relative">
                  {result ? (
                    <div
                      ref={resultadoRef}
                      tabIndex={-1}
                      data-resultado
                      aria-label="Resultado do cálculo"
                      className="p-6 space-y-6 animate-slide-in-right scroll-mt-44 outline-none"
                    >
                      <ResultsSummary result={result} />
                      <Card className="glass-card">
                        <CardHeader className="pb-3 border-b border-white/5">
                          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground tracking-wide">
                            <BarChart3 className="h-4 w-4 text-primary" />
                            Evolução do Saldo
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4">
                          <EvolutionChart result={result} />
                        </CardContent>
                      </Card>

                      {result.thesisType === 'FLUXO_COMPLETO' && result.fullFlowResult ? (
                        <Card className="glass-card">
                          <CardHeader className="pb-3 border-b border-white/5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground">Cronograma de Amortização</CardTitle>
                              <ExportButtons result={result} />
                            </div>
                          </CardHeader>
                          <CardContent className="pt-3">
                            <FullFlowTable result={result.fullFlowResult} />
                          </CardContent>
                        </Card>
                      ) : (
                        <Card className="glass-card">
                          <CardHeader className="pb-3 border-b border-white/5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground">Memória de Cálculo</CardTitle>
                              <ExportButtons result={result} />
                            </div>
                          </CardHeader>
                          <CardContent className="pt-3">
                            <MemoryTable rows={result.memoryRows} indexType={result.indexType} />
                          </CardContent>
                        </Card>
                      )}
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
                <aside className="border-r border-white/5 overflow-y-auto bg-card/20 backdrop-blur-sm relative glass-panel mb-0 rounded-none border-y-0 border-l-0">
                  <div className="p-5">
                    <ComparadorForm onResult={setCompareResult} />
                  </div>
                </aside>
                <section className="overflow-y-auto bg-transparent relative">
                  {compareResult ? (
                    <div className="p-6 space-y-6 animate-slide-in-right">
                      <div className="flex items-center justify-between">
                        <div>
                          <h2 className="text-base font-semibold">Comparação de Cenários</h2>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {compareResult.scenarios.filter(s => !s.error).length} cenários calculados
                            · Montante base: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(compareResult.initialAmount)}
                          </p>
                        </div>
                      </div>
                      <ComparadorResult result={compareResult} />
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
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
              <IndexAdmin />
            </TabsContent>

            {/* Tab: Câmbio */}
            <TabsContent value="cambio" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <ExchangePanel />
            </TabsContent>

            {/* Tab: PTAX Oficial */}
            <TabsContent value="ptax" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <PtaxPanel />
            </TabsContent>

            {/* Tab: Tesouraria */}
            <TabsContent value="tesouraria" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <TesourariaPanel />
            </TabsContent>

            {/* Tab: Opções */}
            <TabsContent value="opcoes" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <OptionsPanel />
            </TabsContent>

            {/* Tab: WACC */}
            <TabsContent value="wacc" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <WaccPanel />
            </TabsContent>

            {/* Tab: Aposentadoria */}
            <TabsContent value="aposentadoria" className="flex-1 m-0 data-[state=active]:flex flex-col">
              <RetirementPanel />
            </TabsContent>

          </Tabs>
        </main>

      <footer className="border-t border-white/5 py-4 text-center bg-card/20 backdrop-blur-md relative z-10">
        <p className="text-xs text-muted-foreground">
          CDI · Selic · IPCA · IGP-M · INCC via{' '}
          <span className="text-primary font-medium">BCB SGS</span>
          {' · '}SOFR via <span className="text-primary font-medium">FRED</span>
        </p>
      </footer>

      {/* ── Barra de abas inferior (só celular) + espaçador para o conteúdo não ficar atrás dela ── */}
      <div className="md:hidden shrink-0" style={{ height: `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))` }} />
      <MobileBottomNav activeTab={activeTab} onSelect={goTab} onMore={() => setMobileMenuOpen(true)} />
    </div>
  );
}
