import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Globe, 
  TrendingUp, 
  Calculator, 
  Info, 
  AlertCircle,
  HelpCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NumberField, valorCampo } from '@/components/ui/number-field';
import { datasNoTextoBR } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { 
  getWaccSetores, 
  getWaccPaises, 
  getWaccMarketParams, 
  WaccSetor, 
  WaccPais, 
  WaccRequest 
} from '@/lib/api';
import { 
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface WaccFormProps {
  onCalculate: (data: WaccRequest) => void;
  loading: boolean;
}

type MoedaWacc = WaccRequest['moeda'];

/** Referência de mercado de uma moeda/regime (GET /api/wacc/parametros-mercado). */
interface ReferenciaMercado {
  rf: number;
  erp: number;
  fonte: string;
  dataBase?: string;
  observacao?: string;
  /** Inflação esperada da moeda, % a.a. (meta oficial). */
  inflacaoEsperada?: number;
}

/** Resposta da API: referência padrão (BRL nominal) + tabela por moeda e regime. */
type ParametrosMercadoResposta = ReferenciaMercado & {
  porMoeda?: Partial<Record<MoedaWacc, { nominal: ReferenciaMercado; real: ReferenciaMercado }>>;
};

type PaisComDataBase = WaccPais & { dataBase?: string; moeda?: string };

/** Taxa livre de risco do dólar levada para outra moeda pelo diferencial de inflação, em % com 2 casas. */
export function rfPelaInflacao(rfUSD: number, inflacaoMoeda: number, inflacaoUSD: number): number {
  return Math.round((((1 + rfUSD / 100) * (1 + inflacaoMoeda / 100)) / (1 + inflacaoUSD / 100) - 1) * 10000) / 100;
}

export function WaccForm({ onCalculate, loading }: WaccFormProps) {
  const [setores, setSetores] = useState<WaccSetor[]>([]);
  const [paises, setPaises] = useState<PaisComDataBase[]>([]);
  const [marketParams, setMarketParams] = useState<ParametrosMercadoResposta | null>(null);

  /** Rf/ERP de referência na moeda (regime nominal); sem tabela por moeda, só a padrão (BRL). */
  const referenciaDaMoeda = (m: ParametrosMercadoResposta | null, moeda: MoedaWacc): ReferenciaMercado | null => {
    if (!m) return null;
    if (m.porMoeda?.[moeda]) return m.porMoeda[moeda]!.nominal;
    return moeda === 'BRL' ? m : null;
  };

  const refUSD = marketParams?.porMoeda?.USD?.nominal;
  /** Rf, prêmio e inflações de referência da moeda. No dólar não há ajuste de inflação. */
  const valoresDaReferencia = (ref: ReferenciaMercado, usd: ReferenciaMercado | undefined, moeda: MoedaWacc): Partial<WaccRequest> => ({
    taxaLivreDeRisco: ref.rf,
    premioRiscoMercado: ref.erp,
    inflacaoEsperada: moeda === 'USD' ? undefined : ref.inflacaoEsperada,
    inflacaoUSD: moeda === 'USD' ? undefined : usd?.inflacaoEsperada,
  });

  const [formData, setFormData] = useState<WaccRequest>({
    setor: '',
    pais: 'BRA',
    moeda: 'BRL',
    taxaLivreDeRisco: 0,
    premioRiscoMercado: 0,
    betaDesalavancado: 0,
    premioRiscoPais: 0,
    premioTamanho: 0,
    marketCap: 0,
    dividaBruta: 0,
    aliquotaIR: 34,
    custoDividaPreTax: 0,
  });

  useEffect(() => {
    async function loadData() {
      try {
        const [s, p, m] = await Promise.all([
          getWaccSetores(),
          getWaccPaises(),
          getWaccMarketParams()
        ]);
        const parametros = m as ParametrosMercadoResposta;
        setSetores(s);
        setPaises(p);
        setMarketParams(parametros);

        // Inicial: Brasil em BRL — Rf/ERP de referência na mesma moeda do cálculo
        const brasil = p.find(item => item.codigo === 'BRA');
        setFormData(prev => {
          const ref = referenciaDaMoeda(parametros, prev.moeda);
          return {
            ...prev,
            ...(ref && valoresDaReferencia(ref, parametros.porMoeda?.USD?.nominal, prev.moeda)),
            premioRiscoPais: brasil?.crp || 0
          };
        });
      } catch (err) {
        console.error('Erro ao carregar dados do WACC:', err);
      }
    }
    loadData();
  }, []);

  const handleSetorChange = (setorId: string) => {
    const s = setores.find(item => item.id === setorId);
    setFormData(prev => ({
      ...prev,
      setor: setorId,
      betaDesalavancado: s?.betaDesalavancado || prev.betaDesalavancado
    }));
  };

  /** Troca a moeda e reaplica Rf/ERP de referência compatíveis com ela. */
  const comMoeda = (prev: WaccRequest, moeda: MoedaWacc): WaccRequest => {
    if (moeda === prev.moeda) return prev;
    const ref = referenciaDaMoeda(marketParams, moeda);
    return {
      ...prev,
      moeda,
      ...(ref ? valoresDaReferencia(ref, refUSD, moeda) : { inflacaoEsperada: undefined, inflacaoUSD: undefined }),
    };
  };

  const handlePaisChange = (paisCodigo: string) => {
    const p = paises.find(item => item.codigo === paisCodigo);
    setFormData(prev => comMoeda(
      { ...prev, pais: paisCodigo, premioRiscoPais: p?.crp || 0 },
      paisCodigo === 'BRA' ? 'BRL' : (paisCodigo === 'USA' ? 'USD' : prev.moeda)
    ));
  };

  const referenciaAtual = referenciaDaMoeda(marketParams, formData.moeda);
  const fmtPct = (v: number) => `${v.toFixed(2).replace('.', ',')}%`;
  const dataBaseCRP = paises.find(item => item.codigo === formData.pais)?.dataBase;

  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Entrada inválida nunca vira 0: bloqueia o envio e leva o foco ao campo com erro
    const invalido = Object.values(formData).some(v => typeof v === 'number' && Number.isNaN(v));
    if (invalido) {
      setErroEnvio('Corrija os campos numéricos inválidos antes de calcular.');
      (document.activeElement as HTMLElement | null)?.blur?.();
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 60);
      return;
    }
    setErroEnvio(null);
    onCalculate(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {erroEnvio && <p role="alert" className="text-sm text-erro">{erroEnvio}</p>}
      {/* ── Seção 1: Identificação ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <Building2 className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Identificação da Empresa</h3>
        </div>
        
        <div className="grid grid-cols-1 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Setor de Atuação
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-xs">
                    Define o Beta Desalavancado (Risco do Negócio) conforme tabelas de Damodaran.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <select
              className="w-full h-9 rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={formData.setor}
              onChange={(e) => handleSetorChange(e.target.value)}
              required
            >
              <option value="" disabled>Selecione um setor...</option>
              {setores.map(s => (
                <option key={s.id} value={s.id}>{s.nome} ({s.nomeEn})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">País de Atuação</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={formData.pais}
                onChange={(e) => handlePaisChange(e.target.value)}
              >
                {paises.map(p => (
                  <option key={p.codigo} value={p.codigo}>{p.nome}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Moeda do Cálculo</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={formData.moeda}
                onChange={(e) => setFormData(prev => comMoeda(prev, e.target.value as MoedaWacc))}
              >
                <option value="BRL">BRL (R$)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Seção 2: Risco de Mercado ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <Globe className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Risco de Mercado (CAPM)</h3>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Taxa Livre de Risco (Rf)
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-xs">
                    {referenciaAtual
                      ? `Referência ${formData.moeda} nominal ${fmtPct(referenciaAtual.rf)} (data-base ${referenciaAtual.dataBase ? datasNoTextoBR(referenciaAtual.dataBase) : '—'}). ${referenciaAtual.observacao ?? ''}`
                      : `Informe a Rf em ${formData.moeda} (mesma moeda e regime do cálculo).`}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <div className="relative">
              <NumberField
                bloquearInvalido
                tipo="taxa" negativo aria-label="Taxa livre de risco"
                className="pr-8"
                value={valorCampo(formData.taxaLivreDeRisco)}
                onValueChange={(v) => setFormData(prev => ({ ...prev, taxaLivreDeRisco: v ?? 0, inflacaoEsperada: undefined, inflacaoUSD: undefined }))}
                placeholder="ex: 4,20"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium uppercase">% a.a.</span>
            </div>
          </div>

          {formData.moeda !== 'USD' && refUSD?.inflacaoEsperada !== undefined && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Inflação esperada ({formData.moeda})</Label>
              <div className="relative">
                <NumberField
                  bloquearInvalido
                  tipo="taxa" negativo aria-label="Inflação esperada"
                  className="pr-8"
                  value={formData.inflacaoEsperada ?? null}
                  onValueChange={(v) => setFormData(prev => v == null || !(v > -100)
                    ? { ...prev, inflacaoEsperada: undefined, inflacaoUSD: undefined }
                    : { ...prev, inflacaoEsperada: v, inflacaoUSD: refUSD.inflacaoEsperada, taxaLivreDeRisco: rfPelaInflacao(refUSD.rf, v, refUSD.inflacaoEsperada!) })}
                  placeholder="não usada"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium uppercase">% a.a.</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {formData.inflacaoEsperada !== undefined
                  ? `Recalcula a Rf: ${fmtPct(refUSD.rf)} em dólar, inflação de ${fmtPct(refUSD.inflacaoEsperada)} nos EUA.`
                  : 'Rf digitada: a inflação não entra na conta.'}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Equity Risk Premium (ERP)
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-xs">
                    {referenciaAtual
                      ? `Prêmio de mercado maduro (Damodaran, ${referenciaAtual.dataBase ? datasNoTextoBR(referenciaAtual.dataBase) : 'data-base não informada'}): ${fmtPct(referenciaAtual.erp)}. O risco-país entra à parte (CRP).`
                      : 'Prêmio pelo risco de mercado maduro; o risco-país entra à parte (CRP).'}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <div className="relative">
              <NumberField
                bloquearInvalido
                tipo="taxa" aria-label="Equity Risk Premium"
                className="pr-8"
                value={valorCampo(formData.premioRiscoMercado)}
                onValueChange={(v) => setFormData(prev => ({ ...prev, premioRiscoMercado: v ?? 0 }))}
                placeholder="ex: 5,80"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium uppercase">% a.a.</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Beta Desalavancado (β)
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-xs">
                    Beta do setor sem dívida. Sugerido automaticamente ao selecionar o setor.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <NumberField
                bloquearInvalido
              tipo="taxa" aria-label="Beta desalavancado"
              value={valorCampo(formData.betaDesalavancado)}
              onValueChange={(v) => setFormData(prev => ({ ...prev, betaDesalavancado: v ?? 0 }))}
              placeholder="ex: 1,05"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Risco País (CRP)
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-xs">
                    Country Risk Premium (Damodaran{dataBaseCRP ? `, ${datasNoTextoBR(dataBaseCRP)}` : ''}). Sugerido automaticamente ao selecionar o país.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <div className="relative">
              <NumberField
                bloquearInvalido
                tipo="taxa" aria-label="Prêmio de risco-país"
                className="pr-8"
                value={valorCampo(formData.premioRiscoPais)}
                onValueChange={(v) => setFormData(prev => ({ ...prev, premioRiscoPais: v ?? 0 }))}
                placeholder="ex: 4,30"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium uppercase">% a.a.</span>
            </div>
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Seção 3: Estrutura de Capital ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <TrendingUp className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Estrutura de Capital</h3>
        </div>

        <div className="grid grid-cols-1 gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Market Cap (Equity)</Label>
              <NumberField
                bloquearInvalido
                tipo="monetario" aria-label="Valor de mercado do patrimônio"
                value={valorCampo(formData.marketCap)}
                onValueChange={(v) => setFormData(prev => ({ ...prev, marketCap: v ?? 0 }))}
                placeholder="Valor de Mercado"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Dívida Bruta (Market Value)</Label>
              <NumberField
                bloquearInvalido
                tipo="monetario" aria-label="Dívida bruta"
                value={valorCampo(formData.dividaBruta)}
                onValueChange={(v) => setFormData(prev => ({ ...prev, dividaBruta: v ?? 0 }))}
                placeholder="Dívida de Mercado"
                required
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Alíquota de IR Efetiva (IRPJ+CSLL)
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent side="right" className="max-w-xs text-xs">
                    No Brasil (Lucro Real): tipicamente 34%.
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </Label>
            <div className="relative">
              <NumberField
                bloquearInvalido
                tipo="taxa" aria-label="Alíquota de IR"
                className="pr-8"
                value={valorCampo(formData.aliquotaIR)}
                onValueChange={(v) => setFormData(prev => ({ ...prev, aliquotaIR: v ?? 0 }))}
                placeholder="ex: 34"
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium uppercase">%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Seção 4: Custo da Dívida ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <Calculator className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Custo da Dívida</h3>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
            Kd Pré-Impostos (Custo Bruto da Dívida)
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <HelpCircle className="h-3 w-3 cursor-help text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent side="right" className="max-w-xs text-xs">
                  Taxa anual média paga sobre as dívidas onerosas da firma.
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </Label>
          <div className="relative">
            <NumberField
                bloquearInvalido
              tipo="taxa" aria-label="Custo da dívida pré-impostos"
              className="pr-8"
              value={valorCampo(formData.custoDividaPreTax)}
              onValueChange={(v) => setFormData(prev => ({ ...prev, custoDividaPreTax: v ?? 0 }))}
              placeholder="ex: 12,50"
              required
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground font-medium uppercase">% a.a.</span>
          </div>
        </div>
      </div>

      <div className="pt-4">
        <Button 
          type="submit" 
          disabled={loading || !formData.setor} 
          className="w-full flex items-center justify-center gap-2 h-11"
        >
          <Calculator className="h-4 w-4" />
          {loading ? 'Calculando...' : 'Calcular WACC / CMPC'}
        </Button>
        <p className="text-xs text-center text-muted-foreground mt-3 uppercase tracking-tighter">
          Fundamentação: Metodologia Aswath Damodaran (NYU Stern){referenciaAtual?.dataBase ? ` · Dados ${datasNoTextoBR(referenciaAtual.dataBase)}` : ''}
        </p>
      </div>
    </form>
  );
}
