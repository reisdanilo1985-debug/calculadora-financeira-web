import React from 'react';
import { TrendingUp } from 'lucide-react';
import { useInView } from '@/hooks/useInView';

/** Pontos do mini-gráfico de evolução (SVG puro, sem dependências). */
const CHART_POINTS = '0,58 50,52.6 100,47.1 150,41.5 200,35.7 250,29.9 300,24 350,18 400,12';

/** Exemplo real: R$ 1 milhão a 100% do CDI. Fator e saldo final conferem com a Calculadora do Cidadão do Bacen. */
const RESUMO = [
  { label: 'Índice', value: '100% do CDI' },
  { label: 'Período', value: '02/01/2025 a 02/01/2026' },
  { label: 'Fator', value: '1,14324227' },
];

const MEMORY_ROWS = [
  { date: '02/01/2025', rate: '12,15', balance: 'R$ 1.000.455,13' },
  { date: '03/01/2025', rate: '12,15', balance: 'R$ 1.000.910,47' },
  { date: '06/01/2025', rate: '12,15', balance: 'R$ 1.001.366,01' },
  { date: '07/01/2025', rate: '12,15', balance: 'R$ 1.001.821,76' },
];

/**
 * "Screenshot" do terminal construído em HTML/CSS — sempre nítido, zero peso
 * de imagem, com leve perspectiva 3D que endireita no hover.
 */
export function TerminalPreview() {
  const { ref, inView } = useInView<HTMLDivElement>();

  return (
    <section className="relative w-full max-w-[1000px] mx-auto px-6 pb-20 z-10">
      <div ref={ref} className={`animate-on-scroll ${inView ? 'in-view' : ''}`}>
        <div className="terminal-tilt glass-panel rounded-xl overflow-hidden">
          {/* Barra de janela */}
          <div className="flex items-center gap-2 px-4 py-3 bg-black/40 border-b border-white/5">
            <span className="h-3 w-3 rounded-full bg-red-500/70" />
            <span className="h-3 w-3 rounded-full bg-yellow-500/70" />
            <span className="h-3 w-3 rounded-full bg-green-500/70" />
            <span className="ml-3 text-xs text-muted-foreground font-mono truncate">
              correcao-financeira — terminal
            </span>
          </div>

          {/* Resumo do exemplo */}
          {/* flex-wrap: no celular os índices descem para a linha de baixo em vez de serem recortados */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-2 bg-black/20 border-b border-white/5 whitespace-nowrap">
            {RESUMO.map(t => (
              <span key={t.label} className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums shrink-0">
                <span className="text-muted-foreground">{t.label}</span>
                <span className="text-foreground">{t.value}</span>
              </span>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-0">
            {/* Gráfico de evolução */}
            <div className="p-5 border-b md:border-b-0 md:border-r border-white/5">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold text-muted-foreground tracking-wide uppercase">
                  Evolução do Saldo — CDI
                </span>
              </div>
              <svg viewBox="0 0 400 70" className="w-full h-auto" aria-hidden="true">
                <polyline
                  points={CHART_POINTS}
                  fill="none"
                  stroke="hsl(39 100% 57%)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="400" cy="12" r="3.5" fill="hsl(39 100% 57%)" />
              </svg>
              <div className="flex items-baseline justify-between mt-3">
                <span className="text-xs text-muted-foreground font-mono">R$ 1.000.000,00</span>
                <span className="text-sm font-bold text-emerald-400 font-mono tabular-nums">R$ 1.143.242,27</span>
              </div>
            </div>

            {/* Memória de cálculo */}
            <div className="p-5">
              <span className="text-xs font-semibold text-muted-foreground tracking-wide uppercase">
                Memória de Cálculo
              </span>
              <table className="w-full mt-3 text-xs font-mono tabular-nums">
                <thead>
                  <tr className="text-muted-foreground text-left">
                    <th className="font-medium pb-1.5">Data</th>
                    <th className="font-medium pb-1.5">Taxa</th>
                    <th className="font-medium pb-1.5 text-right">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {MEMORY_ROWS.map(r => (
                    <tr key={r.date} className="border-t border-white/5">
                      <td className="py-1.5 text-muted-foreground">{r.date}</td>
                      <td className="py-1.5 text-foreground/80">{r.rate}%</td>
                      <td className="py-1.5 text-right text-emerald-400">{r.balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-muted-foreground mt-3">
                Fator diário BACEN · exportável em Excel e PDF
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
