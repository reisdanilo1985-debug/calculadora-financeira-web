import React, { useEffect, useState } from 'react';
import { getMarketPulse, MarketAsset } from '@/lib/api';
import { ArrowUpRight, ArrowDownRight, Activity } from 'lucide-react';
import { fmtPct } from '@/lib/formatacao';

/** Recolhe o ticker ao rolar (libera 32 px de tela útil no celular). */
function useRolou(limite = 24) {
  const [rolou, setRolou] = useState(false);
  useEffect(() => {
    const onScroll = () => setRolou(window.scrollY > limite);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [limite]);
  return rolou;
}

export function LiveTickerBar() {
  const rolou = useRolou();
  return (
    <div
      role="region"
      aria-label="Cotações de mercado"
      data-ticker
      data-recolhido={rolou || undefined}
      className={`overflow-hidden transition-[height] duration-200 ${rolou ? 'h-0' : 'h-8'}`}
      // recolhido: fora da árvore de acessibilidade e da ordem de tabulação
      {...(rolou ? { inert: '' as unknown as boolean } : {})}
    >
      <TickerConteudo />
    </div>
  );
}

function TickerConteudo() {
  const [pulse, setPulse] = useState<MarketAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const data = await getMarketPulse();
        setPulse(data);
        setFailed(false);
      } catch (err) {
        console.error('Failed to load market pulse', err);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    }
    load();
    const int = setInterval(load, 30 * 1000); // atualiza a cada 30s
    return () => clearInterval(int);
  }, []);

  if (pulse.length === 0) {
    // Mesma altura (32px) em todos os estados: o espaçador do cabeçalho fixo depende dela
    return (
      <div className="h-8 bg-black/50 border-b border-white/10 flex items-center justify-center">
        {!loading && failed ? (
          <span className="text-[11px] font-mono text-muted-foreground">Cotações indisponíveis</span>
        ) : (
          <Activity className="h-4 w-4 text-primary animate-pulse" />
        )}
      </div>
    );
  }

  return (
    <div className="h-8 overflow-hidden bg-black/80 border-b border-primary/20 relative group">
      {/* leitura assistiva: uma única vez, em lista, sem a animação */}
      <ul className="sr-only">
        {pulse.map(a => (
          <li key={a.symbol}>{a.name}: {formatValue(a)}, variação {fmtPct(a.changePercent, 2, { sinal: true })}</li>
        ))}
      </ul>
      {/* Sombreamento lateral */}
      <div className="absolute left-0 top-0 bottom-0 w-12 bg-gradient-to-r from-black/80 to-transparent z-10 pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-12 bg-gradient-to-l from-black/80 to-transparent z-10 pointer-events-none" />

      <div aria-hidden="true" className="flex h-full items-center animate-marquee group-hover:[animation-play-state:paused] motion-reduce:animate-none motion-reduce:overflow-x-auto">
        {[...pulse, ...pulse, ...pulse].map((asset, i) => {
          const isUp = asset.change >= 0;
          return (
            <div key={`${asset.symbol}-${i}`} className="flex items-center mx-4 gap-2 text-[11px] font-mono shrink-0">
              <span className="text-muted-foreground font-semibold tracking-wider">{asset.name}</span>
              <span className="text-foreground">{formatValue(asset)}</span>
              <span className={`flex items-center ${isUp ? 'text-emerald-400' : 'text-rose-400'}`}>
                {isUp ? <ArrowUpRight className="h-3 w-3 mr-0.5" /> : <ArrowDownRight className="h-3 w-3 mr-0.5" />}
                {fmtPct(asset.changePercent, 2, { sinal: true })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function formatValue(asset: MarketAsset): string {
  const { price, currency, type } = asset;
  if (type === 'yield') return fmtPct(price);
  if (type === 'index') return price.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (currency === 'BRL') {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: price >= 1000 ? 0 : 2 }).format(price);
  }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: currency || 'USD', maximumFractionDigits: price >= 1000 ? 0 : 2 }).format(price);
}
