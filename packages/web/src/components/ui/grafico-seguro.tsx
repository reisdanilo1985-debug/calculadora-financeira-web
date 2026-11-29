import { Component, Suspense, type ReactNode } from 'react';

interface Estado { falhou: boolean }

/**
 * Falha de import do gráfico (recharts fora do precache, sem rede): mostra aviso no lugar do gráfico
 * e tenta de novo sozinho quando a conexão volta. O painel principal (tabelas, campos) continua de pé.
 */
class Limite extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { falhou: false };
  static getDerivedStateFromError(): Estado { return { falhou: true }; }
  private aoVoltar = () => this.setState({ falhou: false });
  componentDidUpdate() {
    if (this.state.falhou) window.addEventListener('online', this.aoVoltar, { once: true });
  }
  componentWillUnmount() { window.removeEventListener('online', this.aoVoltar); }
  render() {
    if (this.state.falhou) {
      return (
        <div role="status" data-testid="grafico-indisponivel" className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
          <p>Gráfico indisponível offline. Os valores e tabelas continuam corretos; o gráfico volta quando a conexão voltar.</p>
          <button type="button" className="lbl underline" onClick={this.aoVoltar}>Tentar de novo</button>
        </div>
      );
    }
    return this.props.children;
  }
}

/** Gráfico carregado sob demanda, com falha isolada e retry (use com `lazy(() => import(...))`). */
export function GraficoSeguro({ children, altura = 'h-[280px] sm:h-[400px]' }: { children: ReactNode; altura?: string }) {
  return (
    <Limite>
      <Suspense fallback={<div role="status" aria-label="Carregando gráfico" className={`${altura} w-full animate-pulse rounded bg-muted`} />}>
        {children}
      </Suspense>
    </Limite>
  );
}
