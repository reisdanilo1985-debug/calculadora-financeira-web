import React, { useState } from 'react';
import {
  User,
  Landmark,
  TrendingUp,
  HeartPulse,
  BarChart3,
  HelpCircle,
  Calculator,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NumberField } from '@/components/ui/number-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RetirementRequest } from '@/lib/api';

interface RetirementFormProps {
  onCalculate: (data: RetirementRequest) => void;
  loading: boolean;
}

const DEFAULT_INPUT: RetirementRequest = {
  idadeAtual: 35,
  idadeAposentadoria: 65,
  expectativaVida: 90,
  genero: 'M',
  patrimonioTributavel: 0,
  saldoPGBL: 0,
  saldoVGBL: 0,
  rendaAluguel: 0,
  aporteMensal: 2000,
  aportePGBL: 0,
  aporteVGBL: 0,
  incluirINSS: true,
  salarioContribuicao: 5000,
  tempoContribuicaoAnos: 10,
  gastoMensalDesejado: 8000,
  incluirInflacaoMedica: true,
  gastoMensalSaude: 1200,
  perfilRisco: 'moderado',
  ipcaMeta: 3.5,
  tabelaPGBL: 'regressiva',
  numeroSimulacoes: 1000,
};

export function RetirementForm({ onCalculate, loading }: RetirementFormProps) {
  const [form, setForm] = useState<RetirementRequest>(DEFAULT_INPUT);

  const set = (field: Partial<RetirementRequest>) => setForm(prev => ({ ...prev, ...field }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCalculate(form);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      {/* ── Dados Pessoais ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <User className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Dados Pessoais</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Idade Atual</Label>
            <NumberField tipo="inteiro" min={18} max={90} aria-label="Idade atual" value={form.idadeAtual}
              onValueChange={v => set({ idadeAtual: v ?? 0 })} required />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Idade de Aposentadoria</Label>
            <NumberField tipo="inteiro" min={form.idadeAtual + 1} max={99} aria-label="Idade de aposentadoria" value={form.idadeAposentadoria}
              onValueChange={v => set({ idadeAposentadoria: v ?? 0 })} required />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Expectativa de Vida</Label>
            <NumberField tipo="inteiro" min={form.idadeAposentadoria + 1} max={110} aria-label="Expectativa de vida" value={form.expectativaVida}
              onValueChange={v => set({ expectativaVida: v ?? 0 })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Gênero
              <span title="Usado nas regras do INSS (EC 103/2019): idade mínima 65 (H) / 62 (M) e tempo mínimo 20 (H) / 15 (M) anos. Não há tábua de mortalidade: o horizonte é a expectativa de vida informada."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <select
              className="w-full h-9 rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={form.genero}
              onChange={e => set({ genero: e.target.value as 'M' | 'F' })}
            >
              <option value="M">Masculino</option>
              <option value="F">Feminino</option>
            </select>
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Patrimônio Atual ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <Landmark className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Patrimônio Atual (R$)</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Patrimônio Investido
              <span title="Total investido hoje: CDB, Tesouro Direto, ações, FIIs, fundos, LCI/LCA etc."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <NumberField tipo="monetario" aria-label="Patrimônio investido" value={form.patrimonioTributavel || ''}
              onValueChange={v => set({ patrimonioTributavel: v ?? 0 })}
              placeholder="R$ 0,00" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Renda de Aluguel (R$/mês)
              <span title="Renda mensal de imóveis — entra corrigida pela inflação até e durante a aposentadoria."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <NumberField tipo="monetario" aria-label="Renda de aluguel" value={form.rendaAluguel || ''}
              onValueChange={v => set({ rendaAluguel: v ?? 0 })}
              placeholder="R$ 0,00" />
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Aportes Mensais ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <TrendingUp className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Aportes Mensais (R$)</h3>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
            Aporte Mensal
            <span title="Quanto você investe por mês, somando todos os destinos. É o principal motor do resultado."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
          </Label>
          <NumberField tipo="monetario" aria-label="Aporte mensal" value={form.aporteMensal || ''}
            onValueChange={v => set({ aporteMensal: v ?? 0 })}
            placeholder="ex: 2.000" />
          <p className="text-xs text-muted-foreground">
            Dica: aporte constante e tempo pesam mais que a rentabilidade — cada ano a mais de aporte encurta anos de
            trabalho lá na frente.
          </p>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── INSS ── */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary">
            <Landmark className="h-4 w-4" />
            <h3 className="text-sm font-semibold uppercase tracking-wider">Previdência Social (INSS)</h3>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs text-muted-foreground">Incluir</span>
            <input
              type="checkbox"
              checked={form.incluirINSS}
              onChange={e => set({ incluirINSS: e.target.checked })}
              className="h-4 w-4 rounded border-input"
            />
          </label>
        </div>
        {form.incluirINSS && (
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Salário de Contribuição (R$/mês)</Label>
              <NumberField tipo="monetario" aria-label="Salário de contribuição" value={form.salarioContribuicao || ''}
                onValueChange={v => set({ salarioContribuicao: v ?? 0 })}
                placeholder="ex: 5.000" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
                Tempo de Contribuição (anos)
                <span title="Anos já contribuídos. O motor soma os anos restantes até a aposentadoria (sem contribuições depois dela). O benefício só entra na projeção a partir dos 65 (H) / 62 (M) anos, com teto e salário mínimo de 2026."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
              </Label>
              <NumberField tipo="inteiro" aria-label="Tempo de contribuição" value={form.tempoContribuicaoAnos || ''}
                onValueChange={v => set({ tempoContribuicaoAnos: v ?? 0 })}
                placeholder="ex: 10" />
            </div>
          </div>
        )}
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Gastos na Aposentadoria ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <HeartPulse className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Gastos na Aposentadoria</h3>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Gasto Mensal Desejado (R$ de hoje)
              <span title="Valor em R$ de hoje. O motor trabalha em termos reais (descontada a inflação): gastos, rendas e patrimônio ficam em poder de compra atual."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <NumberField tipo="monetario" aria-label="Gasto mensal desejado" value={form.gastoMensalDesejado || ''}
              onValueChange={v => set({ gastoMensalDesejado: v ?? 0 })}
              placeholder="ex: 8.000" required />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Gasto Saúde (R$/mês)
              <span title="Plano de saúde e despesas médicas. Cresce IPCA + 3% a.a."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <div className="flex flex-wrap items-center gap-x-3">
              <NumberField wrapperClassName="flex-1 min-w-[150px]" tipo="monetario" aria-label="Gasto mensal com saúde" value={form.gastoMensalSaude || ''}
                onValueChange={v => set({ gastoMensalSaude: v ?? 0 })}
                placeholder="ex: 1.200"
                disabled={!form.incluirInflacaoMedica} />
              <label className="flex items-center gap-1 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={form.incluirInflacaoMedica}
                  onChange={e => set({ incluirInflacaoMedica: e.target.checked })}
                  className="h-4 w-4 rounded border-input"
                />
                <span className="text-xs text-muted-foreground">+3% a.a.</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="h-px bg-white/5" />

      {/* ── Premissas ── */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-primary">
          <BarChart3 className="h-4 w-4" />
          <h3 className="text-sm font-semibold uppercase tracking-wider">Premissas de Mercado</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Perfil de Risco</Label>
            <select
              className="w-full h-9 rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={form.perfilRisco}
              onChange={e => set({ perfilRisco: e.target.value as any })}
            >
              <option value="conservador">Conservador</option>
              <option value="moderado">Moderado</option>
              <option value="agressivo">Agressivo</option>
            </select>
            <p className="text-xs text-muted-foreground">
              {{
                conservador: 'Tesouro IPCA+, CDB, LCI/LCA.',
                moderado: '50% renda fixa + 50% ações/FIIs.',
                agressivo: '80% renda variável (ações + BDRs).',
              }[form.perfilRisco] ?? ''}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Meta IPCA (% a.a.)
              <span title="O cálculo é em R$ de hoje (termos reais); a Meta IPCA converte o patrimônio na aposentadoria para R$ nominais. Meta contínua do CMN: 3,0% a.a. (Resolução CMN 5.141/2024)."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <div className="relative">
              <NumberField tipo="taxa" min={0} aria-label="Meta IPCA" value={form.ipcaMeta || ''}
                onValueChange={v => set({ ipcaMeta: v ?? 3.5 })}
                placeholder="ex: 3,5"
                className="pr-12" />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">% a.a.</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
              Simulações Monte Carlo
              <span title="Quanto mais simulações, mais preciso. Máximo: 5.000."><HelpCircle className="h-3 w-3 text-muted-foreground" /></span>
            </Label>
            <select
              className="w-full h-9 rounded-md border border-input bg-background/50 px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              value={form.numeroSimulacoes}
              onChange={e => set({ numeroSimulacoes: +e.target.value })}
            >
              <option value={500}>500 (rápido)</option>
              <option value={1000}>1.000 (padrão)</option>
              <option value={2000}>2.000 (preciso)</option>
              <option value={5000}>5.000 (máximo)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="pt-4">
        <Button type="submit" disabled={loading} className="w-full flex items-center justify-center gap-2 h-11">
          <Calculator className="h-4 w-4" />
          {loading ? 'Simulando...' : 'Simular Aposentadoria'}
        </Button>
        <p className="text-xs text-center text-muted-foreground mt-3 uppercase tracking-tighter opacity-60">
          Monte Carlo com semente · EC 103/2019 · Portaria MPS/MF 13/2026
        </p>
      </div>
    </form>
  );
}
