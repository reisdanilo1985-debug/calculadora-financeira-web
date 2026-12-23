import { useLevarAoResultado } from '@/hooks/useLevarAoResultado';
import React, { useEffect, useRef, useState } from 'react';
import { mensagemErro } from '@/lib/erros';
import { Landmark, Scale, RefreshCw, CheckCircle2, AlertTriangle, Calculator } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  PremissasSnapshot,
  getPremissasTesouraria,
  refreshPremissasTesouraria,
  runTesourariaCalc,
} from '@/lib/api';
import { executarComoAdmin, mensagemErroAdmin } from '@/lib/adminToken';
import { datasNoTextoBR, formatDate } from '@/lib/utils';
import { AreaCalculo, CATALOGO } from './catalogo';
import { TesourariaForm } from './TesourariaForm';
import { DecisionView } from './DecisionView';
import { LinhaAcoes } from '@/components/ui/linha-acoes';

/** Premissas ao vivo (escalares + curvas pré/real do Tesouro). */
const LIVE_KEYS = ['cdiAa', 'selicMeta', 'ipcaFocus12m', 'usdbrl', 'eurusd', 'sofrAa', 'diPre', 'real'];

function pct(n?: number) {
  return n == null ? '—' : `${(n * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

/** Uma tela para as duas abas de cálculos: Tesouraria e Contábil e débitos. */
export function TesourariaPanel({ area = 'tesouraria' }: { area?: AreaCalculo }) {
  const { titulo, grupos, calculos } = CATALOGO[area];
  const IconeArea = area === 'contabil' ? Scale : Landmark;
  const [snapshot, setSnapshot] = useState<PremissasSnapshot | null>(null);
  const [snapLoading, setSnapLoading] = useState(true);
  const [selected, setSelected] = useState<string>(calculos[0].nome);
  /** Resultado + corpo enviado (o veredito precisa dos inputs) e o cálculo a que pertence. */
  const [ultimo, setResult] = useState<{ nome: string; body: any; valores: Record<string, any>; data: any } | null>(null);
  // Só vale para o cálculo que o gerou: ler o resultado de um com os campos de outro derrubava a aba.
  const result = ultimo?.nome === selected ? ultimo : null;
  const resultadoRef = useLevarAoResultado<HTMLDivElement>(result);
  const [calcLoading, setCalcLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calc = calculos.find(c => c.nome === selected)!;
  /** Só interessa a quem usa taxa de mercado no formulário. */
  const usaPremissas = area === 'tesouraria';

  // Limpa o resultado ao trocar de calculador (evita veredito órfão na tela).
  // Resposta que chega depois da troca é descartada: ela é do cálculo anterior.
  const pedido = useRef(0);
  useEffect(() => {
    pedido.current++;
    setResult(null);
    setError(null);
    setCalcLoading(false);
  }, [selected]);

  useEffect(() => {
    if (!usaPremissas) return;
    let active = true;
    (async () => {
      try {
        const snap = await getPremissasTesouraria();
        if (active) setSnapshot(snap);
      } catch {
        if (active) setSnapshot(null);
      } finally {
        if (active) setSnapLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [usaPremissas]);

  // Reconstruir as premissas é operação administrativa (token pedido na hora, só em memória).
  const handleRefresh = async () => {
    setSnapLoading(true);
    setError(null);
    try {
      setSnapshot(await executarComoAdmin(token => refreshPremissasTesouraria(token), 'atualizar as premissas de mercado'));
    } catch (err: any) {
      /* mantém o snapshot atual e explica (503 sem token no servidor, cancelado, 429...) */
      setError(mensagemErroAdmin(err, 'Falha ao atualizar premissas de mercado.'));
    } finally {
      setSnapLoading(false);
    }
  };

  const handleSubmit = async (body: Record<string, any>, valores: Record<string, any>) => {
    const meu = ++pedido.current;
    setCalcLoading(true);
    setError(null);
    try {
      const data = await runTesourariaCalc(selected, body);
      if (meu !== pedido.current) return;
      setResult({ nome: selected, body, valores, data });
    } catch (err: any) {
      if (meu !== pedido.current) return;
      setError(mensagemErro(err, 'Erro no cálculo. Revise os parâmetros — taxas em %, prazos em dias.'));
      setResult(null);
    } finally {
      if (meu === pedido.current) setCalcLoading(false);
    }
  };

  const liveStale =
    snapshot && LIVE_KEYS.some(k => snapshot.proveniencia[k]?.flagDesatualizado);

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[400px_1fr] max-w-[1600px] mx-auto w-full h-full">
      {/* ── Sidebar: seletor + formulário ── */}
      <aside className="border-r border-white/5 overflow-y-auto bg-card/20 relative glass-panel mb-0 rounded-none border-y-0 border-l-0">
        <div className="p-5 space-y-5">
          <div className="flex items-center gap-2">
            <IconeArea className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-bold tracking-tight">{titulo}</h2>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tes-calculo" className="text-xs text-muted-foreground">Cálculo</label>
            <Select value={selected} onValueChange={setSelected}>
              <SelectTrigger id="tes-calculo">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {grupos.map(grupo => (
                  <SelectGroup key={grupo}>
                    <SelectLabel className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                      {grupo}
                    </SelectLabel>
                    {calculos.filter(c => c.grupo === grupo).map(c => (
                      <SelectItem key={c.nome} value={c.nome}>
                        {c.titulo}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{calc.descricao}</p>
          </div>

          <TesourariaForm calc={calc} snapshot={snapshot} loading={calcLoading} onSubmit={handleSubmit} onEditar={() => setError(null)} />
        </div>
      </aside>

      {/* ── Main: premissas + resultado ── */}
      <section className="overflow-y-auto bg-transparent relative p-6 space-y-6">
        {/* Selo de premissas */}
        {usaPremissas && <Card className="glass-card">
          <CardHeader className="pb-3 border-b border-white/5">
            <LinhaAcoes
              empilhar={false}
              titulo={
                <CardTitle className="text-sm font-semibold flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground tracking-wide">
                  <Landmark className="h-4 w-4 text-primary" />
                  <span>Premissas de mercado</span>
                  {snapshot && (
                    <span className="text-xs font-normal text-muted-foreground whitespace-nowrap">· {formatDate(snapshot.dataRef)}</span>
                  )}
                </CardTitle>
              }
              acoes={<>
                {snapshot &&
                  (liveStale ? (
                    <span className="flex items-center gap-1 text-xs text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded">
                      <AlertTriangle className="h-3 w-3" /> desatualizado
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 rounded">
                      <CheckCircle2 className="h-3 w-3" /> atualizado
                    </span>
                  ))}
                <button
                  onClick={handleRefresh}
                  disabled={snapLoading}
                  title="Atualizar premissas"
                  className="botao-tatil botao-tatil--suave p-1 min-h-11 min-w-11 flex items-center justify-center md:min-h-9 md:min-w-9"
                >
                  <RefreshCw className={`h-4 w-4 ${snapLoading ? 'animate-spin' : ''}`} />
                </button>
              </>}
            />
          </CardHeader>
          <CardContent className="pt-4">
            {snapshot ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {[
                  ['CDI', snapshot.escalares.cdiAa, 'cdiAa'],
                  ['Selic', snapshot.escalares.selicMeta, 'selicMeta'],
                  ['IPCA 12m', snapshot.escalares.ipcaFocus12m, 'ipcaFocus12m'],
                  ['SOFR', snapshot.escalares.sofrAa, 'sofrAa'],
                ].map(([label, val, key]) => (
                  <div key={key as string} className="rounded border border-white/5 bg-white/5 px-3 py-2" title={datasNoTextoBR(snapshot.proveniencia[key as string]?.fonte ?? '')}>
                    <div className="text-xs text-muted-foreground">{label as string}</div>
                    <div className="text-sm font-semibold tabular-nums text-foreground mt-0.5">{pct(val as number)}</div>
                  </div>
                ))}
                <div className="rounded border border-white/5 bg-white/5 px-3 py-2" title={datasNoTextoBR(snapshot.proveniencia.usdbrl?.fonte ?? '')}>
                  <div className="text-xs text-muted-foreground">USD/BRL</div>
                  <div className="text-sm font-semibold tabular-nums text-foreground mt-0.5">
                    {snapshot.escalares.usdbrl.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                  </div>
                </div>
                <div className="rounded border border-white/5 bg-white/5 px-3 py-2" title={datasNoTextoBR(snapshot.proveniencia.eurusd?.fonte ?? '')}>
                  <div className="text-xs text-muted-foreground">EUR/USD</div>
                  <div className="text-sm font-semibold tabular-nums text-foreground mt-0.5">
                    {snapshot.escalares.eurusd.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{snapLoading ? 'Carregando premissas…' : 'Premissas indisponíveis: digite as taxas.'}</p>
            )}
            {snapshot && (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                {([
                  ['Curva pré', 'diPre', snapshot.curvas.diPre?.length],
                  ['Curva real', 'real', snapshot.curvas.real?.length],
                ] as const).map(([label, key, n]) => {
                  const prov = snapshot.proveniencia[key];
                  const live = prov && !prov.flagDesatualizado;
                  return (
                    <span key={key} className={`flex items-center gap-1 ${live ? 'text-primary' : 'text-amber-400'}`} title={datasNoTextoBR(prov?.fonte ?? '')}>
                      {live ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                      {label} {n ? `(${n} vért.)` : ''} · {!prov || prov.fonte.includes('(seed)') ? 'valor fixo do sistema' : datasNoTextoBR(prov.fonte).replace(' (LKG)', ', último valor disponível')}
                    </span>
                  );
                })}
                <span className="flex items-center gap-1 text-amber-400"><AlertTriangle className="h-3 w-3" aria-hidden="true" /> Cupom cambial: valor fixo do sistema, não é cotação do dia</span>
              </div>
            )}
          </CardContent>
        </Card>}

        {/* Resultado */}
        <Card ref={resultadoRef} className="glass-card scroll-mt-28">
          <CardHeader className="pb-3 border-b border-white/5">
            <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground tracking-wide">
              <Calculator className="h-4 w-4 text-primary" />
              {calc.titulo}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4">
            {error && (
              <div role="alert" className="mb-4 text-sm text-erro bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {error}
              </div>
            )}
            {result ? (
              <div className="animate-fade-in">
                <DecisionView calc={calc} valores={result.valores} body={result.body} result={result.data} snapshot={snapshot} />
              </div>
            ) : (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm text-muted-foreground">
                  Preencha os parâmetros e clique em <span className="text-primary font-medium">Calcular</span>.
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  O resultado vem em três camadas: o <span className="text-foreground/80">veredito</span> (a decisão em uma
                  frase), o <span className="text-foreground/80">conceito</span> (entenda o que está por trás) e o{' '}
                  <span className="text-foreground/80">modo mesa</span> (números, fórmula e premissas para auditoria).
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
