import React from 'react';
import {
  Calculator,
  GitCompare,
  Globe,
  TrendingUp,
  Landmark,
  CandlestickChart,
  Percent,
  PiggyBank,
  Scale,
} from 'lucide-react';
import { Icone12C } from '@/components/hp12c/Icone12C';

export interface NavItem {
  key: string;
  label: string;
  /** Rótulo curto (barra inferior no celular). */
  short: string;
  icon: React.ComponentType<{ className?: string }>;
  grupo: GrupoNav;
}

export type GrupoNav = 'Correção' | 'Mercado' | 'Tesouraria' | 'Contábil' | 'Planejamento';

/** Seções da plataforma — dirige a navbar (desktop), o menu lateral e a barra inferior (mobile). */
export const NAV_ITEMS: NavItem[] = [
  { key: 'calculadora', label: 'Calculadora', short: 'Calc.', icon: Calculator, grupo: 'Correção' },
  { key: 'comparador', label: 'Comparador', short: 'Compar.', icon: GitCompare, grupo: 'Correção' },
  { key: 'cambio', label: 'Câmbio', short: 'Câmbio', icon: Globe, grupo: 'Mercado' },
  { key: 'ptax', label: 'PTAX BCB', short: 'PTAX', icon: TrendingUp, grupo: 'Mercado' },
  { key: 'opcoes', label: 'Opções', short: 'Opções', icon: CandlestickChart, grupo: 'Mercado' },
  { key: 'tesouraria', label: 'Tesouraria', short: 'Tesour.', icon: Landmark, grupo: 'Tesouraria' },
  { key: 'hp12c', label: 'Calculadora 12C', short: '12C', icon: Icone12C, grupo: 'Tesouraria' },
  { key: 'contabil', label: 'Contábil e débitos', short: 'Contábil', icon: Scale, grupo: 'Contábil' },
  { key: 'wacc', label: 'WACC', short: 'WACC', icon: Percent, grupo: 'Planejamento' },
  { key: 'aposentadoria', label: 'Aposentadoria', short: 'Aposent.', icon: PiggyBank, grupo: 'Planejamento' },
];

/** Seções por assunto, na ordem do menu. */
export const GRUPOS_NAV: { grupo: GrupoNav; itens: NavItem[] }[] = (['Correção', 'Mercado', 'Tesouraria', 'Contábil', 'Planejamento'] as const)
  .map(grupo => ({ grupo, itens: NAV_ITEMS.filter(i => i.grupo === grupo) }));

/** Situação dos índices: fora do menu (é manutenção); o acesso fica no rodapé. */
export const ABA_INDICES = 'indices';

/** Abas com atalho direto na barra inferior do celular; as demais ficam em "Mais". */
export const PRIMARY_TABS: readonly string[] = ['calculadora', 'comparador', 'cambio', 'tesouraria', 'hp12c'];
