import React, { useState, useMemo } from 'react';
import { fmtNum } from '@/lib/formatacao';
import { NumberField } from '@/components/ui/number-field';
import { Download, Landmark, AlertCircle, HelpCircle, X, FileSpreadsheet, BookOpen } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DateInputBR } from '@/components/ui/date-input-br';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { getPtaxSummary, PtaxSummaryData } from '@/lib/api';
import { hojeISO, somarDiasISO } from '@/lib/datas';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

const PTAX_LATAM = ['ARS', 'CLP', 'MXN', 'COP', 'PEN', 'UYU', 'PYG'];
const PTAX_MAJORS = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CNY', 'AUD', 'CAD'];

// Identidade visual mantendo paleta emerald/primary da aplicação
const COLORS: Record<string, string> = {
  USD: '#10b981', // primary/emerald
  EUR: '#3b82f6', // blue
  GBP: '#8b5cf6', // violet
  JPY: '#f43f5e', // rose
  CHF: '#f59e0b', // amber
  CNY: '#ef4444', // red
  ARS: '#60a5fa', 
  CLP: '#ef4444', 
  MXN: '#22c55e', 
  COP: '#facc15', 
  PEN: '#ef4444', 
  UYU: '#3b82f6', 
  PYG: '#ef4444', 
};

/**
 * Data civil 'AAAA-MM-DD' de Brasília (fuso em que a PTAX é publicada), sem
 * depender do fuso do navegador nem do servidor:
 *   - "AAAA-MM-DD" ou dataHoraCotacao da Olinda ("AAAA-MM-DD HH:mm:ss.SSS",
 *     já em horário de Brasília) → os 10 primeiros caracteres;
 *   - instante ISO com fuso ("…Z") → convertido para America/Sao_Paulo.
 */
function isoBrasilia(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}(?:$| )/.test(valor)) return valor.slice(0, 10);
  const d = new Date(valor);
  if (isNaN(d.getTime())) return String(valor).slice(0, 10);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const parte = (tipo: string) => partes.find(p => p.type === tipo)?.value ?? '';
  return `${parte('year')}-${parte('month')}-${parte('day')}`;
}

/** 'DD/MM/AAAA' da data civil de Brasília */
function dataBR(valor: string): string {
  return isoBrasilia(valor).split('-').reverse().join('/');
}

/** Data civil de uma cotação: dataHoraCotacao publicada pela Olinda (fallback: instante) */
function diaCotacao(q: { date: string; timestamp?: string }): string {
  return q.timestamp ? isoBrasilia(q.timestamp) : isoBrasilia(q.date);
}

const BULLETIN_HELP = [
  {
    icon: '🔒',
    title: 'Fechamento Oficial (Padrão)',
    description: 'A cotação mais usada no mercado financeiro brasileiro. É publicada no final do dia útil e serve como referência oficial para contratos, exportações, importações e conversões jurídicas.',
    when: 'Atualização de contratos em dólar, cálculo de dívidas cambiais, processos judiciais com correção em moeda estrangeira.',
  },
  {
    icon: '🌅',
    title: 'Abertura',
    description: 'Primeira cotação do dia, publicada logo no início do pregão. Reflete o preço do dólar antes de qualquer movimentação significativa do mercado naquele dia.',
    when: 'Comparar o comportamento do dólar ao longo do dia, análises de variação intradiária.',
  },
  {
    icon: '🔄',
    title: 'Boletim Intermediário',
    description: 'Cotações divulgadas ao longo do dia útil, entre a abertura e o fechamento. Podem existir um ou mais boletins intermediários dependendo da volatilidade do mercado.',
    when: 'Análises de volatilidade intradiária, acompanhamento em tempo real durante o pregão.',
  },
  {
    icon: '📋',
    title: 'Todos os Boletins no Dia',
    description: 'Exibe todos os registros publicados pelo BCB em cada dia: abertura, intermediários e fechamento juntos. Gera um volume maior de dados.',
    when: 'Análises técnicas detalhadas, estudos de comportamento cambial ao longo do dia.',
  },
];

function BulletinHelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative z-10 w-full max-w-lg glass-card rounded-xl border border-white/10 shadow-2xl p-6 space-y-5 max-h-[80vh] overflow-y-scroll scrollbar-thin scrollbar-thumb-white/20 scrollbar-track-transparent"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold">O que é cada Boletim PTAX?</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              O Banco Central publica a cotação oficial (PTAX) em boletins ao longo do dia. Cada um representa um momento diferente do mercado.
            </p>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 p-1 rounded-md hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Items */}
        <div className="space-y-3">
          {BULLETIN_HELP.map(item => (
            <div key={item.title} className="rounded-lg bg-white/5 border border-white/8 p-4 space-y-1.5">
              <p className="text-sm font-semibold">
                {item.icon} {item.title}
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
              <p className="text-xs text-primary/80">
                <span className="font-semibold text-foreground/60">Quando usar: </span>
                {item.when}
              </p>
            </div>
          ))}
        </div>

        {/* Tip */}
        <div className="rounded-lg bg-primary/10 border border-primary/20 px-4 py-3">
          <p className="text-xs text-primary/90">
            <span className="font-semibold">💡 Dica:</span> Para a maioria dos casos — contratos, relatórios financeiros e correções monetárias — use sempre o <strong>Fechamento Oficial</strong>.
          </p>
        </div>
      </div>
    </div>
  );
}

export function PtaxPanel() {
  // Datas civis do relógio do usuário (toISOString() já é "amanhã" após 21h no Brasil)
  const [startDate, setStartDate] = useState(() => somarDiasISO(hojeISO(), -30));
  const [endDate, setEndDate] = useState(() => hojeISO());
  const [currency, setCurrency] = useState('USD');
  const [bulletin, setBulletin] = useState('Fechamento');
  const [showHelp, setShowHelp] = useState(false);
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<PtaxSummaryData | null>(null);
  const [conversionAmount, setConversionAmount] = useState<number | undefined>(undefined);

  const handleFetch = async () => {
    if (!startDate || !endDate) {
      setError('Informe as datas inicial e final.');
      return;
    }
    // Datas 'AAAA-MM-DD' comparam como texto; um único dia (início = fim) é permitido.
    if (startDate > endDate) {
      setError('Data inicial não pode ser posterior à final.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      // Enviadas como data civil 'AAAA-MM-DD' (sem hora nem fuso).
      const data = await getPtaxSummary(currency, startDate, endDate, bulletin);
      setSummary(data);
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Erro ao buscar dados do PTAX da base Olinda do BCB.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadAccountingCSV = () => {
    if (!summary) return;
    const fmt = (n: number) => fmtNum(n, 4);
    const periodLabel = `${dataBR(summary.periodStart)} a ${dataBR(summary.periodEnd)}`;
    const rows = [
      ['Conversão de Demonstrações Contábeis - PTAX BCB'],
      [`Moeda: ${summary.currency}/BRL`],
      [`Período: ${periodLabel}`],
      [`Boletim: ${summary.bulletinType}`],
      [],
      ['Aplicação', 'Tipo de Cotação', 'Data', 'Compra (R$)', 'Venda (R$)'],
      [
        'Contas de Resultado (DRE)',
        'Cotação Média do Período',
        periodLabel,
        fmt(summary.averageBuyRate),
        fmt(summary.averageSellRate),
      ],
      [
        'Contas Patrimoniais (BP)',
        'PTAX de Fechamento do Período',
        dataBR(summary.lastQuoteDate),
        fmt(summary.lastQuoteBuy),
        fmt(summary.lastQuoteSell),
      ],
    ];
    const csvContent = rows.map(r => r.join(';')).join('\n');
    const blob = new Blob(['﻿' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `conversao_contabil_${summary.currency}_${isoBrasilia(summary.periodStart)}_a_${isoBrasilia(summary.periodEnd)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadCSV = () => {
    if (!summary || summary.quotes.length === 0) return;
    
    const headers = ['Data', 'Boletim', 'Compra', 'Venda'];
    if (summary.quotes[0].buyParity !== undefined) headers.push('Paridade Compra', 'Paridade Venda');
    
    const csvContent = [
      headers.join(';'),
      ...summary.quotes.map(q => {
        const row = [
          diaCotacao(q).split('-').reverse().join('/'),
          q.bulletinType,
          q.buyRate.toString().replace('.', ','),
          q.sellRate.toString().replace('.', ','),
        ];
        if (q.buyParity !== undefined) row.push(q.buyParity.toString().replace('.', ','), q.sellParity!.toString().replace('.', ','));
        return row.join(';');
      })
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ptax_bcb_${currency}_${bulletin}_${startDate}_a_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const chartData = useMemo(() => {
    if (!summary) return [];
    return summary.quotes.map(q => ({
      date: diaCotacao(q).split('-').reverse().slice(0, 2).join('/'),
      fullDate: diaCotacao(q),
      compra: q.buyRate,
      venda: q.sellRate
    }));
  }, [summary]);

  return (
    <>
    {showHelp && <BulletinHelpModal onClose={() => setShowHelp(false)} />}
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[380px_1fr] max-w-[1600px] mx-auto w-full">
      {/* Sidebar: Form */}
      <aside className="border-r border-white/5 overflow-y-auto bg-card/20 backdrop-blur-sm glass-panel mb-0 rounded-none border-y-0 border-l-0 p-5">
        <h2 className="text-lg font-semibold flex items-center gap-2 mb-1">
          <Landmark className="h-5 w-5 text-primary" />
          Câmbio PTAX Oficial
        </h2>
        <p className="text-xs text-muted-foreground mb-6">
          Consulte cotações oficiais de compra e venda extraídas diretamente da API Olinda do Banco Central do Brasil.
        </p>
        
        <div className="space-y-5">
          <div className="space-y-1.5">
             <Label>Moeda da Conversão</Label>
             <select
               value={currency}
               onChange={e => setCurrency(e.target.value)}
               className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
             >
               <optgroup label="Principais PTAX">
                 {PTAX_MAJORS.map(c => <option key={c} value={c}>{c}</option>)}
               </optgroup>
               <optgroup label="América Latina">
                 {PTAX_LATAM.map(c => <option key={c} value={c}>{c}</option>)}
               </optgroup>
             </select>
          </div>
          
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Tipo de Boletim PTAX</Label>
              <button
                onClick={() => setShowHelp(true)}
                className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-primary transition-colors"
                type="button"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                O que é cada boletim?
              </button>
            </div>
             <select
               value={bulletin}
               onChange={e => setBulletin(e.target.value)}
               className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-ring"
             >
               <option value="Fechamento">Fechamento Oficial (Padrão)</option>
               <option value="Abertura">Abertura</option>
               <option value="Intermediário">Boletim Intermediário</option>
               <option value="Todos">Todos os Boletins no Dia</option>
             </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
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
            <div role="alert" className="flex items-center gap-2 text-sm text-erro bg-destructive/10 p-3 rounded border border-destructive/20">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <Button onClick={handleFetch} disabled={loading} className="w-full">
            {loading ? 'Consultando Olinda BCB...' : 'Extrair PTAX'}
          </Button>
        </div>
      </aside>

      {/* Main Content: Results */}
      <section className="overflow-y-auto p-6 space-y-6">
        {!summary ? (
          <div className="h-full flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
            <div className="rounded-full bg-primary/10 border border-primary/20 p-5">
              <Landmark className="h-10 w-10 text-primary/60" />
            </div>
            <div>
              <p className="text-base font-medium text-foreground/80">Monitor PTAX</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                Selecione uma moeda e o período para verificar a paridade e a variação da PTAX oficial no painel.
              </p>
            </div>
          </div>
        ) : (
          <div className="animate-fade-in space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Landmark className="h-5 w-5 text-primary" />
                Dossiê PTAX - {summary.currency} ({summary.bulletinType})
              </h3>
              <Button variant="outline" size="sm" onClick={handleDownloadCSV} className="gap-2">
                <Download className="h-4 w-4" />
                Baixar Histórico Completo
              </Button>
            </div>

            {/* ── Conversão de Demonstrações Contábeis ── */}
            <Card className="glass-card ring-1 ring-primary/30 bg-gradient-to-br from-primary/[0.06] to-transparent">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-base font-semibold flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-primary" />
                      Conversão de Demonstrações Contábeis
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Cotações prontas para conversão de DFs em moeda estrangeira (CPC 02 / IAS 21).
                      Use a <strong className="text-foreground/80">média do período</strong> para contas de resultado (DRE)
                      e a <strong className="text-foreground/80">PTAX de fechamento</strong> para contas patrimoniais (BP).
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleDownloadAccountingCSV} className="gap-2 shrink-0">
                    <FileSpreadsheet className="h-4 w-4" />
                    Exportar CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-blue-500/20 bg-blue-500/[0.04] p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-blue-400/80">DRE · Resultado</span>
                      <span className="text-[10px] text-muted-foreground">Cotação Média</span>
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-muted-foreground">Compra:</span>
                        <span className="font-mono text-sm">R$ {fmtNum(summary.averageBuyRate, 4)}</span>
                      </div>
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-muted-foreground">Venda:</span>
                        <span className="font-mono text-xl font-semibold text-blue-400">R$ {fmtNum(summary.averageSellRate, 4)}</span>
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground/70 pt-1 border-t border-blue-500/10">
                      Média aritmética de {summary.businessDays} dia(s) com cotação no período.
                    </p>
                  </div>

                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.04] p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400/80">BP · Patrimonial</span>
                      <span className="text-[10px] text-muted-foreground">PTAX Fechamento</span>
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-muted-foreground">Compra:</span>
                        <span className="font-mono text-sm">R$ {fmtNum(summary.lastQuoteBuy, 4)}</span>
                      </div>
                      <div className="flex justify-between items-baseline">
                        <span className="text-xs text-muted-foreground">Venda:</span>
                        <span className="font-mono text-xl font-semibold text-emerald-400">R$ {fmtNum(summary.lastQuoteSell, 4)}</span>
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground/70 pt-1 border-t border-emerald-500/10">
                      Última cotação disponível: {dataBR(summary.lastQuoteDate)}.
                    </p>
                  </div>
                </div>

                {/* Conversor rápido */}
                <div className="rounded-lg border border-white/8 bg-white/[0.02] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <Label className="text-xs">Simulador de Conversão</Label>
                    <span className="text-[10px] text-muted-foreground">Informe um valor em {summary.currency} para ver a equivalência em R$</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground font-medium shrink-0">{summary.currency}</span>
                    <NumberField
                      tipo="monetario" min={0} aria-label={`Valor em ${summary.currency}`}
                      value={conversionAmount}
                      onValueChange={setConversionAmount}
                      placeholder="ex: 100.000"
                      className="font-mono"
                      wrapperClassName="flex-1"
                    />
                  </div>
                  {(() => {
                    const amount = conversionAmount;
                    if (amount === undefined || !(amount > 0)) return null;
                    const fmtBRL = (n: number) =>
                      n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    const dre = amount * summary.averageSellRate;
                    const bp = amount * summary.lastQuoteSell;
                    return (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                        <div className="rounded-md bg-blue-500/[0.06] border border-blue-500/10 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wider text-blue-400/70">DRE (Média Venda)</p>
                          <p className="font-mono text-sm font-semibold text-blue-300">R$ {fmtBRL(dre)}</p>
                        </div>
                        <div className="rounded-md bg-emerald-500/[0.06] border border-emerald-500/10 px-3 py-2">
                          <p className="text-[10px] uppercase tracking-wider text-emerald-400/70">BP (PTAX Fechamento Venda)</p>
                          <p className="font-mono text-sm font-semibold text-emerald-300">R$ {fmtBRL(bp)}</p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="glass-card ring-1 ring-primary/20">
                <CardHeader className="py-3 pb-0">
                  <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Último Valor</CardTitle>
                </CardHeader>
                <CardContent className="py-3">
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">{dataBR(summary.lastQuoteDate)}</p>
                    <div className="flex justify-between items-baseline pt-1">
                      <span className="text-xs text-muted-foreground">Compra:</span>
                      <span className="font-mono text-base font-medium">R$ {fmtNum(summary.lastQuoteBuy, 4)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs text-muted-foreground">Venda:</span>
                      <span className="font-mono text-base font-medium text-primary">R$ {fmtNum(summary.lastQuoteSell, 4)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass-card">
                <CardHeader className="py-3 pb-0">
                  <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Média no Período</CardTitle>
                </CardHeader>
                <CardContent className="py-3">
                  <div className="space-y-1 pt-4">
                    <div className="flex justify-between items-baseline pt-1">
                      <span className="text-xs text-muted-foreground">Média Compra:</span>
                      <span className="font-mono text-sm">R$ {fmtNum(summary.averageBuyRate, 4)}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs text-muted-foreground">Média Venda:</span>
                      <span className="font-mono text-sm">R$ {fmtNum(summary.averageSellRate, 4)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass-card">
                <CardHeader className="py-3 pb-0">
                  <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Extremos</CardTitle>
                </CardHeader>
                <CardContent className="py-3">
                  <div className="space-y-1 pt-4">
                    <div className="flex justify-between items-baseline pt-1 group" title={dataBR(summary.minSellDate)}>
                      <span className="text-xs text-muted-foreground">Mínima (V):</span>
                      <span className="font-mono text-sm">R$ {fmtNum(summary.minSellRate, 4)}</span>
                    </div>
                    <div className="flex justify-between items-baseline group" title={dataBR(summary.maxSellDate)}>
                      <span className="text-xs text-muted-foreground">Máxima (V):</span>
                      <span className="font-mono text-sm text-rose-500">R$ {fmtNum(summary.maxSellRate, 4)}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="glass-card">
                <CardHeader className="py-3 pb-0">
                  <CardTitle className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Volume e Base</CardTitle>
                </CardHeader>
                <CardContent className="py-3">
                  <div className="space-y-1 pt-4">
                    <div className="flex justify-between items-baseline pt-1">
                      <span className="text-xs text-muted-foreground">Dias Comerciais:</span>
                      <span className="font-mono text-sm font-medium text-emerald-400">{summary.businessDays}</span>
                    </div>
                    <div className="flex justify-between items-baseline">
                      <span className="text-xs text-muted-foreground">Qtd. Registros:</span>
                      <span className="font-mono text-sm">{summary.quotes.length}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {chartData.length > 0 && (
              <Card className="glass-card">
                <CardHeader>
                  <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Gráfico Comparativo PTAX (Compra x Venda)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px] sm:h-[400px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-border/50" vertical={false} />
                        <XAxis 
                          dataKey="date" 
                          stroke="currentColor" 
                          className="text-muted-foreground text-xs" 
                          tickLine={false} 
                          axisLine={false}
                          minTickGap={30}
                        />
                        <YAxis 
                          stroke="currentColor" 
                          className="text-muted-foreground text-xs" 
                          tickLine={false} 
                          axisLine={false}
                          tickFormatter={(val) => `R$ ${fmtNum(val, 2)}`}
                          domain={['auto', 'auto']}
                        />
                        <Tooltip 
                          contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))', borderRadius: '8px' }}
                          formatter={(value: number, name: string) => [`R$ ${fmtNum(value, 4)}`, name.toLowerCase() === 'compra' ? 'Compra' : 'Venda']}
                          labelFormatter={(label: string, payload: ReadonlyArray<{ payload?: { fullDate?: string } }>) => {
                            const bruto = payload?.[0]?.payload?.fullDate;
                            return bruto ? dataBR(bruto) : label;
                          }}
                          labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600, marginBottom: '4px' }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                        <Line
                          type="monotone"
                          dataKey="compra"
                          name="Compra"
                          stroke={'#3b82f6'}
                          strokeOpacity={0.8}
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="venda"
                          name="Venda"
                          stroke={'#10b981'}
                          strokeWidth={2}
                          dot={false}
                          activeDot={{ r: 4, strokeWidth: 0 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </section>
    </div>
    </>
  );
}
