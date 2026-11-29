import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { NAV_ITEMS, PRIMARY_TABS } from '@/lib/navItems';
import { useTecladoVirtual } from '@/hooks/useTecladoVirtual';

/** Altura da barra (sem a área segura inferior). Usada também no espaçador da HomePage. */
export const BOTTOM_NAV_HEIGHT = 56;

interface MobileBottomNavProps {
  activeTab: string;
  onSelect: (key: string) => void;
  /** Abre o menu lateral com as demais seções. */
  onMore: () => void;
}

/** Barra de abas fixa no rodapé — só no celular (`md:hidden`). */
export function MobileBottomNav({ activeTab, onSelect, onMore }: MobileBottomNavProps) {
  const items = NAV_ITEMS.filter(i => PRIMARY_TABS.includes(i.key));
  const { aberto: teclado } = useTecladoVirtual();
  // Teclado aberto: a barra de abas sai de cena (libera a área útil; a barra de ação ocupa a base)
  if (teclado) return null;
  const moreActive = !PRIMARY_TABS.includes(activeTab);

  const itemClass = (active: boolean) =>
    `w-full h-full flex flex-col items-center justify-center gap-0.5 text-xs font-semibold uppercase tracking-[0.06em] leading-none ${
      active ? 'text-primary shadow-[inset_0_2px_0_hsl(var(--primary))]' : 'text-muted-foreground'
    }`;

  return (
    <nav
      aria-label="Navegação principal"
      data-bottom-nav
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="grid grid-cols-5" style={{ height: BOTTOM_NAV_HEIGHT }}>
        {items.map(({ key, short, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <li key={key} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelect(key)}
                aria-current={active ? 'page' : undefined}
                className={itemClass(active)}
              >
                <Icon aria-hidden className={`h-5 w-5 ${active ? 'stroke-[2.25]' : ''}`} />
                {/* texto visível abreviado; leitores de tela recebem o nome completo */}
                <span aria-hidden className="truncate max-w-full px-1">{short}</span>
                <span className="sr-only">{label}</span>
              </button>
            </li>
          );
        })}
        <li className="min-w-0">
          <button
            type="button"
            onClick={onMore}
            aria-haspopup="dialog"
            className={itemClass(moreActive)}
          >
            <MoreHorizontal aria-hidden className={`h-5 w-5 ${moreActive ? 'stroke-[2.25]' : ''}`} />
            <span aria-hidden className="truncate max-w-full px-1">Mais</span>
            <span className="sr-only">Mais seções</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}
