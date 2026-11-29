import * as React from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { useTecladoVirtual } from '@/hooks/useTecladoVirtual';
import { BOTTOM_NAV_HEIGHT } from '@/components/layout/MobileBottomNav';
import { cn } from '@/lib/utils';

interface ActionBarProps {
  children: React.ReactNode;
  /** Mensagem de erro do envio (já anunciada por role=alert no formulário; aqui só reforço visual). */
  erro?: string | null;
  /** Id do elemento de erro principal, ligado ao botão por aria-describedby pelo chamador. */
  className?: string;
}

/**
 * Barra de ação (mockup 02): no celular fica fixa logo acima da barra de abas, sempre à vista,
 * respeitando `env(safe-area-inset-bottom)` e o teclado virtual (`visualViewport`); no desktop é uma
 * linha comum no fluxo do formulário. Vai para um portal porque os painéis do formulário usam
 * `backdrop-filter`, que prende descendentes `position: fixed` ao próprio painel.
 */
export function ActionBar({ children, erro, className }: ActionBarProps) {
  const { aberto, ocupado } = useTecladoVirtual();
  const barraRef = React.useRef<HTMLDivElement | null>(null);
  const [altura, setAltura] = React.useState(76);

  // Altura real (o erro pode adicionar uma linha): o espaçador no fluxo evita cobrir o fim do formulário.
  React.useEffect(() => {
    const el = barraRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setAltura(Math.ceil(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Altura real da barra para quem se posiciona acima dela (aviso de atualização, item 13 da revisão)
  React.useEffect(() => {
    document.documentElement.style.setProperty('--barra-acao-h', `${altura}px`);
    return () => { document.documentElement.style.removeProperty('--barra-acao-h'); };
  }, [altura]);

  const conteudo = (
    <div
      ref={barraRef}
      data-action-bar
      // tocar na barra não tira o foco do campo (o teclado não fecha e a barra não muda de lugar no meio do toque)
      onMouseDown={e => { if ((e.target as HTMLElement).closest('button')) e.preventDefault(); }}
      data-erro={erro ? '' : undefined}
      data-teclado={aberto ? '' : undefined}
      className={cn(
        'fixed inset-x-0 z-30 border-t bg-background px-3 pt-2.5',
        erro ? 'border-erro-borda' : 'border-white/10',
        'md:static md:z-auto md:border-0 md:bg-transparent md:px-0 md:pt-4 md:!pb-0 md:!bottom-auto',
        className,
      )}
      style={{
        // com a barra de abas visível: acima dela; com o teclado: colada na base do viewport visual
        bottom: aberto ? ocupado : `calc(${BOTTOM_NAV_HEIGHT}px + env(safe-area-inset-bottom))`,
        paddingBottom: aberto ? 'max(0.625rem, env(safe-area-inset-bottom))' : '0.625rem',
      }}
    >
      {erro && (
        <p aria-hidden="true" className="mb-2 flex items-start gap-1.5 text-xs text-erro">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="max-h-12 overflow-y-auto">{erro}</span>
        </p>
      )}
      <div className="flex gap-2">{children}</div>
    </div>
  );

  return (
    <>
      <div aria-hidden="true" className="md:hidden" style={{ height: altura + 8 }} />
      {typeof document === 'undefined' ? conteudo : createPortal(conteudo, document.body)}
    </>
  );
}
