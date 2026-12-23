import { Component, Suspense, lazy, useState, type ComponentType, type ReactNode } from 'react';
import { AbaSkeleton } from '@/components/ui/aba-skeleton';

interface Estado { falhou: 'download' | 'erro' | null }

/** Marca a falha de baixar o chunk, para não confundir com um erro da própria tela. */
class FalhaDownload extends Error {}
const carregar = <C extends ComponentType<any>>(importador: () => Promise<{ default: C }>) =>
  lazy(() => importador().catch((e) => { throw new FalhaDownload(String(e?.message ?? e)); }));

/** Falha ao baixar o chunk da aba (offline antes de ela ser guardada): aviso + retry ao reconectar. Erro da tela: aviso próprio. */
class LimiteAba extends Component<{ aoTentar: () => void; children: ReactNode }, Estado> {
  state: Estado = { falhou: null };
  static getDerivedStateFromError(e: unknown): Estado { return { falhou: e instanceof FalhaDownload ? 'download' : 'erro' }; }
  private tentar = () => this.props.aoTentar();
  componentDidUpdate() {
    if (this.state.falhou === 'download') window.addEventListener('online', this.tentar, { once: true });
  }
  componentWillUnmount() { window.removeEventListener('online', this.tentar); }
  render() {
    if (this.state.falhou) {
      return (
        <div role="alert" data-testid="aba-indisponivel" className="m-5 space-y-3 rounded border border-border p-4 text-sm">
          {this.state.falhou === 'download' ? (
            <>
              <p className="font-semibold">Esta aba está indisponível offline.</p>
              <p className="text-muted-foreground">Ela ainda não foi baixada neste aparelho. Reconecte à internet: ela carrega sozinha quando a conexão voltar.</p>
            </>
          ) : (
            <>
              <p className="font-semibold">Esta aba parou por um erro.</p>
              <p className="text-muted-foreground">O que você digitou nela se perdeu. Toque em Tentar de novo para abrir de novo.</p>
            </>
          )}
          <button type="button" className="lbl underline" onClick={this.tentar}>Tentar de novo</button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * `React.lazy` guarda a rejeição para sempre; aqui cada tentativa cria um novo `lazy`, e a falha
 * (import rejeitado offline) vira aviso com retry ao reconectar em vez de derrubar a tela principal.
 */
export function abaLazy<C extends ComponentType<any>>(importador: () => Promise<{ default: C }>): C {
  let Corrente: ComponentType<any> = carregar(importador);
  function AbaLazy(props: any) {
    const [tentativa, setTentativa] = useState(0);
    const Comp = Corrente;
    return (
      <LimiteAba
        key={tentativa}
        aoTentar={() => { Corrente = carregar(importador); setTentativa(t => t + 1); }}
      >
        <Suspense fallback={<AbaSkeleton />}>
          <Comp {...props} />
        </Suspense>
      </LimiteAba>
    );
  }
  return AbaLazy as unknown as C;
}
