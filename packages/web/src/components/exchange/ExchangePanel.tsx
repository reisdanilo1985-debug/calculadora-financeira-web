import { useLevarAoResultado } from '@/hooks/useLevarAoResultado';
import React, { useCallback, useState, useEffect, useMemo } from 'react';
import { mensagemErro } from '@/lib/erros';
import { Download, TrendingUp, Globe, BarChart3, AlertCircle, ArrowLeftRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DateInputBR } from '@/components/ui/date-input-br';
import { formatDate } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/ui/number-field';
import { getExchangeRates, getExchangeSummary, getLatestRates, LatestRate, ExchangeRateData, ExchangeSummaryData } from '@/lib/api';
import { hojeISO, somarDiasISO } from '@/lib/datas';
import { lazy } from 'react';
import { GraficoSeguro } from '@/components/ui/grafico-seguro';
const CambioGrafico = lazy(() => import('./CambioGrafico'));
import { fmtPct, fmtNum } from '@/lib/formatacao';
import { converter, fmtMoeda, moedasSemDados } from '@/lib/conversorCambio';
import { LinhaAcoes } from '@/components/ui/linha-acoes';

const AVAILABLE_CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CNY'];

const COLORS: Record<string, string> = {
  USD: '#6fd6a8', // emerald
  EUR: '#9bb7d4', // blue
  GBP: '#b8a6e0', // violet
  JPY: '#ff7a66', // rose
  CHF: '#ffb224', // amber
  CNY: '#ff7a66', // red
};

const ALL_CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CNY'];

const CURRENCY_NAMES: Record<string, string> = {
  BRL: 'Real Brasileiro',
  USD: 'Dólar Americano',
  EUR: 'Euro',
  GBP: 'Libra Esterlina',
  JPY: 'Iene Japonês',
  CHF: 'Franco Suíço',
  CNY: 'Yuan Chinês',
};

function CurrencyConverter() {
  const [latestRates, setLatestRates] = useState<LatestRate[]>([]);
  const [carga, setCarga] = useState<'carregando' | 'pronta' | 'falhou'>('carregando');
  const [amount, setAmount] = useState<number>(1000);
  const [from, setFrom] = useState('BRL');
  const [to, setTo] = useState('USD');

  const carregar = useCallback(() => {
    setCarga('carregando');
    getLatestRates()
      .then(rates => { setLatestRates(rates); setCarga('pronta'); })
      .catch(() => setCarga('falhou'));
  }, []);
  useEffect(carregar, [carregar]);

  const conversao = useMemo(() => converter(amount, from, to, latestRates), [amount, from, to, latestRates]);
  const swap = () => { setFrom(to); setTo(from); };

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <ArrowLeftRight className="h-4 w-4 text-primary" />
        <span className="text-sm font-semibold">Conversor Instantâneo</span>
      </div>

      {/* Amount */}
      <div className="space-y-1.5">
        <Label className="text-xs">Valor</Label>
        <NumberField
          tipo="monetario" aria-label="Valor a converter"
          value={amount || ''}
          onValueChange={v => setAmount(v ?? 0)}
          className="font-mono"
        />
      </div>

      {/* From / To */}
      <div className="flex flex-col md:flex-row md:items-center gap-2">
        <div className="flex-1 space-y-1.5">
          <Label className="text-xs">De</Label>
          <select
            value={from}
            onChange={e => setFrom(e.target.value)}
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
          >
            {ALL_CURRENCIES.map(c => (
              <option key={c} value={c}>{c} — {CURRENCY_NAMES[c]}</option>
            ))}
          </select>
        </div>

        <button onClick={swap} aria-label="Inverter moedas (De ⇄ Para)" className="botao-tatil botao-tatil--suave self-center md:mt-5 p-2 min-h-11 min-w-11 md:min-h-9 md:min-w-9 flex items-center justify-center">
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        <div className="flex-1 space-y-1.5">
          <Label className="text-xs">Para</Label>
          <select
            value={to}
            onChange={e => setTo(e.target.value)}
            className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
          >
            {ALL_CURRENCIES.map(c => (
              <option key={c} value={c}>{c} — {CURRENCY_NAMES[c]}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Result */}
      {conversao.estado === 'ok' ? (
        <div className="rounded-xl bg-black/30 border border-primary/20 p-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-1 text-center">
            Resultado
          </p>
          <p className="font-display font-bold text-primary tabular-nums text-center leading-none"
             style={{ fontSize: 'clamp(1.5rem, 2.5vw, 2rem)' }}>
            {fmtMoeda(conversao.valor, to)}
            <span className="ml-2 text-lg font-semibold text-foreground/85">{to}</span>
          </p>
          <p className="text-xs text-muted-foreground mt-2 text-center">1 {from} = {fmtNum(conversao.taxa, 4)} {to}</p>
          {conversao.cotacoes.map(c => (
            <p key={c.currency} className="text-xs text-muted-foreground mt-0.5 text-center">
              {c.currency}: venda de {c.date.split('-').reverse().join('/')} · {c.fonte ?? 'BCB'}
            </p>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-black/30 border border-white/10 p-4 text-center" role={carga === 'carregando' ? undefined : 'status'}>
          {conversao.estado === 'sem-valor' ? (
            <p className="text-xs text-muted-foreground">Informe um valor para converter</p>
          ) : carga === 'carregando' ? (
            <p className="text-xs text-muted-foreground">Carregando cotações…</p>
          ) : (
            <>
              <p className="text-sm text-erro">
                Sem cotação de {conversao.moedas.join(' e ')} agora: a fonte não respondeu.
              </p>
              <Button type="button" variant="outline" size="sm" className="mt-3" onClick={carregar}>Tentar de novo</Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function ExchangePanel() {
  // Datas civis do relógio do usuário (toISOString() já é "amanhã" após 21h no Brasil)
  const [startDate, setStartDate] = useState(() => somarDiasISO(hojeISO(), -30));
  const [endDate, setEndDate] = useState(() => hojeISO());
  const [selectedCurrencies, setSelectedCurrencies] = useState<string[]>(['USD', 'EUR']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [podeRepetir, setPodeRepetir] = useState(false);
  
  const [rates, setRates] = useState<ExchangeRateData[] | null>(null);
  const resultadoRef = useLevarAoResultado(rates);
  const [summaries, setSummaries] = useState<ExchangeSummaryData[] | null>(null);

  const toggleCurrency = (c: string) => {
    setSelectedCurrencies(prev => 
      prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]
    );
  };

  const handleFetch = async () => {
    if (selectedCurrencies.length === 0) {
      setPodeRepetir(false);
      setError('Selecione pelo menos uma moeda.');
      return;
    }
    if (!startDate || !endDate) {
      setPodeRepetir(false);
      setError('Informe as datas inicial e final.');
      return;
    }
    // Datas 'AAAA-MM-DD' comparam como texto; um único dia (início = fim) é permitido.
    if (startDate > endDate) {
      setPodeRepetir(false);
      setError('Data inicial não pode ser posterior à final.');
      return;
    }

    setError('');
    setPodeRepetir(false);
    setLoading(true);
    try {
      // Enviadas como data civil 'AAAA-MM-DD' (sem hora nem fuso).
      const summaryData = await getExchangeSummary(selectedCurrencies, startDate, endDate);
      const ratesData = await getExchangeRates(selectedCurrencies, startDate, endDate);

      setSummaries(summaryData);
      setRates(ratesData);
      // Moeda sem dados some dos cartões e do gráfico: diz qual e por quê
      const faltando = moedasSemDados(ratesData);
      if (faltando.length) {
        setPodeRepetir(ratesData.some(r => r.erro));
        setError(faltando.join(' '));
      }
    } catch (err: any) {
      setPodeRepetir(true);
      setError(mensagemErro(err, 'Erro ao buscar taxas de câmbio.'));
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadCSV = () => {
    if (!rates || rates.length === 0) return;

    // Build cross-tab data (merged by date)
    const dateMap = new Map<string, any>();
    
    // Initialize all found dates
    rates.forEach(cr => {
      cr.data.forEach(d => {
        if (!dateMap.has(d.date)) {
          dateMap.set(d.date, { date: d.date });
        }
        dateMap.get(d.date)[cr.currency] = d.sellValue;
      });
    });

    const rows = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    
    if (rows.length === 0) return;

    const headers = ['Data', ...selectedCurrencies];
    const csvContent = [
      headers.join(';'),
      ...rows.map(row => {
        return [
          row.date.split('-').reverse().join('/'),
          ...selectedCurrencies.map(c => row[c] !== undefined ? row[c].toString().replace('.', ',') : '')
        ].join(';');
      })
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cambio_${startDate}_a_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Convert separate rate streams into a single list for Recharts
  const chartData = React.useMemo(() => {
    if (!rates) return [];
    const map = new Map<string, any>();
    rates.forEach(cr => {
      cr.data.forEach(d => {
        if (!map.has(d.date)) {
          map.set(d.date, {
            date: d.date.split('-').reverse().slice(0, 2).join('/'),
            fullDate: d.date
          });
        }
        map.get(d.date)[cr.currency] = d.sellValue;
      });
    });
    return Array.from(map.values()).sort((a, b) => a.fullDate.localeCompare(b.fullDate));
  }, [rates]);

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[380px_1fr] max-w-[1600px] mx-auto w-full">
      {/* Sidebar: Form */}
      <aside className="border-r border-white/5 overflow-y-auto bg-card/20 glass-panel mb-0 rounded-none border-y-0 border-l-0 p-5">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-1">
          <Globe className="h-5 w-5 text-primary" />
          Central de Câmbio
        </h2>
        <p className="text-xs text-muted-foreground mb-6">Consulte limites, médias e faça o download histórico de moedas oficiais.</p>
        
        <div className="space-y-5">
          <CurrencyConverter />

          <div className="border-t border-white/5 pt-5 space-y-3">
            <Label>Moedas Opcionais (vs BRL)</Label>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_CURRENCIES.map(c => (
                <button
                  key={c}
                  onClick={() => toggleCurrency(c)}
                  aria-pressed={selectedCurrencies.includes(c)}
                  className="botao-tatil px-3 py-1.5 min-h-11 md:min-h-9 text-xs font-medium"
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Data Inicial</Label>
              <DateInputBR value={startDate} max={endDate} onChange={setStartDate} />
            </div>
            <div className="space-y-1.5">
              <Label>Data Final</Label>
              <DateInputBR value={endDate} min={startDate} onChange={setEndDate} />
            </div>
          </div>

          {error && (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-erro bg-destructive/10 p-3 rounded border border-destructive/20">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
              {podeRepetir && <Button type="button" variant="outline" size="sm" className="ml-auto shrink-0" disabled={loading} onClick={handleFetch}>Tentar de novo</Button>}
            </div>
          )}

          <Button onClick={handleFetch} disabled={loading} className="w-full">
            {loading ? 'Consultando BCB...' : 'Gerar Relatório'}
          </Button>
          </div>
      </aside>

      {/* Main Content: Results */}
      <section ref={resultadoRef} className="scroll-mt-28 overflow-y-auto p-6 space-y-6">
        {!summaries ? (
          <div data-vazio className="h-full hidden lg:flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
            <div className="rounded-full bg-primary/10 border border-primary/20 p-5">
              <BarChart3 className="h-10 w-10 text-primary" />
            </div>
            <div>
              <p className="text-base font-medium text-foreground/80">Nenhum câmbio consultado</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                Selecione as moedas e o período para visualizar os gráficos de evolução e sumários de mercado.
              </p>
            </div>
          </div>
        ) : (
          <div className="animate-fade-in space-y-6">
            <LinhaAcoes
              titulo={
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  Resumo do Período
                </h3>
              }
              acoes={
                <Button variant="outline" size="sm" onClick={handleDownloadCSV} className="gap-2">
                  <Download className="h-4 w-4" />
                  Exportar CSV
                </Button>
              }
            />

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {summaries.map(s => {
                const variation = ((s.maxRate - s.minRate) / s.minRate) * 100;
                const currencyColor = COLORS[s.currency] || 'hsl(var(--primary))';
                return (
                  <Card key={s.currency} className="glass-card card-hover">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                            {s.currency} / BRL
                          </p>
                          <p className="text-xs text-muted-foreground">{CURRENCY_NAMES[s.currency]}</p>
                        </div>
                        <span
                          className="text-xs font-bold px-2 py-0.5 rounded-full font-mono"
                          style={{ backgroundColor: `${currencyColor}22`, color: currencyColor }}
                        >
                          ±{fmtPct(variation, 1)}
                        </span>
                      </div>

                      {/* Featured average */}
                      <p
                        className="font-display font-bold tabular-nums leading-none mb-3"
                        style={{ fontSize: '1.5rem', color: currencyColor }}
                      >
                        R$ {fmtNum(s.averageRate, 4)}
                      </p>
                      <p className="text-xs text-muted-foreground -mt-2 mb-3">Média do período</p>

                      {/* Min / Max row */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-md bg-emerald-500/10 px-2 py-1.5">
                          <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">Mín</p>
                          <p className="text-xs font-mono font-semibold text-emerald-400">R$ {fmtNum(s.minRate, 4)}</p>
                          <p className="text-xs text-muted-foreground font-mono">{s.minRateDate.split('-').reverse().join('/')}</p>
                        </div>
                        <div className="rounded-md bg-rose-500/10 px-2 py-1.5">
                          <p className="text-xs uppercase tracking-wider text-rose-400 font-semibold">Máx</p>
                          <p className="text-xs font-mono font-semibold text-rose-400">R$ {fmtNum(s.maxRate, 4)}</p>
                          <p className="text-xs text-muted-foreground font-mono">{s.maxRateDate.split('-').reverse().join('/')}</p>
                        </div>
                      </div>

                      {s.crossRateUSD && s.currency !== 'USD' && (
                        <div className="flex justify-between text-xs pt-2.5 mt-2.5 border-t border-white/5">
                          <span className="text-muted-foreground">{s.currency}/USD cross</span>
                          <span className="font-mono text-foreground/85">{fmtNum(s.crossRateUSD, 4)}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Chart */}
            {chartData.length > 0 && (
              <Card className="glass-card">
                <CardHeader>
                  <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Evolução Histórica
                  </CardTitle>
                  <p className="text-xs text-muted-foreground font-normal normal-case tracking-normal">
                    Cotações oficiais PTAX do Banco Central (fechamento, 1×/dia útil). A PTAX é a
                    referência de contratos e NDFs — pode diferir do câmbio comercial em tempo real do ticker.
                  </p>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px] sm:h-[400px] w-full">
                    <GraficoSeguro><CambioGrafico chartData={chartData} selectedCurrencies={selectedCurrencies} COLORS={COLORS} /></GraficoSeguro>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
