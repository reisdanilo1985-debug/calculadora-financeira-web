import { useLevarAoResultado } from '@/hooks/useLevarAoResultado';
import React, { useState } from 'react';
import { mensagemErro } from '@/lib/erros';
import { RetirementForm } from './RetirementForm';
import { RetirementResult } from './RetirementResult';
import { runRetirementCalculation, RetirementRequest, RetirementResultData } from '@/lib/api';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart2, Calculator, BrainCircuit } from 'lucide-react';
import { fmtPct } from '@/lib/formatacao';

export function RetirementPanel() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RetirementResultData | null>(null);
  const resultadoRef = useLevarAoResultado(result);
  const [error, setError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState('resultado');

  const handleCalculate = async (data: RetirementRequest) => {
    setLoading(true);
    setError(null);
    try {
      const res = await runRetirementCalculation(data);
      setResult(res);
      setActiveSubTab('resultado');
    } catch (err: any) {
      setError(mensagemErro(err, 'Erro ao processar simulação.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 grid grid-cols-1 lg:grid-cols-[420px_1fr] max-w-[1600px] mx-auto w-full h-full">
      {/* ── Sidebar: Formulário ── */}
      <aside className="border-r border-white/5 overflow-y-auto bg-card/20 relative glass-panel mb-0 rounded-none border-y-0 border-l-0">
        <div className="p-5">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-bold tracking-tight">Planejamento de Aposentadoria</h2>
            <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
          </div>
          <RetirementForm onCalculate={handleCalculate} loading={loading} />
        </div>
      </aside>

      {/* ── Main: Resultados ── */}
      <section ref={resultadoRef} className="scroll-mt-28 overflow-y-auto bg-transparent relative p-6">
        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-erro text-sm">
            {error}
          </div>
        )}

        {result ? (
          <div className="space-y-6 max-w-4xl mx-auto">
            <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="w-full">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-white/5 pb-2">
                <TabsList className="bg-white/5 border border-white/10 p-1 h-10">
                  <TabsTrigger value="resultado" className="text-xs gap-2 px-4 data-[state=active]:bg-primary/20">
                    <BarChart2 className="h-3.5 w-3.5" />
                    Simulação
                  </TabsTrigger>
                </TabsList>
                <div className="flex items-center gap-4 px-2">
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground uppercase font-bold tracking-widest leading-none">Sucesso</p>
                    <p className={`text-xs font-semibold ${result.probabilidadeSucesso >= 85 ? 'text-emerald-400' : result.probabilidadeSucesso >= 70 ? 'text-yellow-400' : 'text-red-400'}`}>
                      {fmtPct(result.probabilidadeSucesso, 0)} das simulações
                    </p>
                  </div>
                </div>
              </div>

              <TabsContent value="resultado" className="mt-0 focus-visible:outline-none">
                <RetirementResult result={result} />
              </TabsContent>
            </Tabs>
          </div>
        ) : (
          <div data-vazio className="h-full hidden lg:flex flex-col items-center justify-center py-20 px-8 text-center gap-5">
            <div className="rounded-full bg-primary/10 border border-primary/20 p-6">
              <BrainCircuit className="h-12 w-12 text-primary" />
            </div>
            <div>
              <p className="text-base font-medium text-foreground/80 tracking-tight">Planejamento de Aposentadoria</p>
              <p className="text-sm text-muted-foreground mt-2 max-w-sm mx-auto leading-relaxed">
                Informe quanto você já tem, quanto aporta por mês e quanto quer gastar — o simulador projeta milhares de
                cenários de mercado (Monte Carlo) e diz a chance do seu plano dar certo. Clique em{' '}
                <span className="text-primary font-medium">Simular Aposentadoria</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
              <span className="text-xs bg-white/5 px-2 py-1 rounded border border-white/5 uppercase tracking-tighter">Monte Carlo</span>
              <span className="text-xs bg-white/5 px-2 py-1 rounded border border-white/5 uppercase tracking-tighter">INSS (EC 103/2019)</span>
              <span className="text-xs bg-white/5 px-2 py-1 rounded border border-white/5 uppercase tracking-tighter">Inflação Médica</span>
              <span className="text-xs bg-white/5 px-2 py-1 rounded border border-white/5 uppercase tracking-tighter">Perfis de Risco</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
