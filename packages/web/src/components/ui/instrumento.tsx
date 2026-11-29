/**
 * Primitivos do visual "instrumento de precisão" (mockups 01/02): Panel, Readout, Segmented, Section.
 * Cores e medidas vêm dos tokens do tema (index.css); aqui só composição — nada de estilo ad hoc nas telas.
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

/* ───────────────────────────── Panel ───────────────────────────── */

interface PanelProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'aside';
  /** Marcas de registro âmbar nos cantos (assinatura visual; usar só no painel principal da tela). */
  reg?: boolean;
  /** Título em caixa-alta (rótulo `lbl`). */
  titulo?: React.ReactNode;
  /** Ação alinhada à direita do título. */
  acao?: React.ReactNode;
}

export function Panel({ as: Tag = 'section', reg, titulo, acao, className, children, ...resto }: PanelProps) {
  return (
    <Tag className={cn('painel', reg && 'painel-reg', className)} {...resto}>
      {(titulo || acao) && (
        <div className="flex items-center justify-between gap-2 mb-3">
          {titulo && <h2 className="lbl">{titulo}</h2>}
          {acao}
        </div>
      )}
      {children}
    </Tag>
  );
}

/* ───────────────────────────── Readout ───────────────────────────── */

export type TomLeitura = 'neutro' | 'alta' | 'queda' | 'sinal';

const TOM: Record<TomLeitura, string> = {
  neutro: 'text-foreground',
  alta: 'text-up',
  queda: 'text-erro',
  sinal: 'text-primary',
};

interface ReadoutProps extends React.HTMLAttributes<HTMLDivElement> {
  rotulo: string;
  valor: React.ReactNode;
  tom?: TomLeitura;
  /** `heroi` = valor grande (resultado principal); `kpi` = faixa de indicadores. */
  tamanho?: 'kpi' | 'heroi';
  /** Texto pequeno antes do valor (ex.: "R$"). */
  prefixo?: string;
  nota?: React.ReactNode;
}

export function Readout({ rotulo, valor, tom = 'neutro', tamanho = 'kpi', prefixo, nota, className, ...resto }: ReadoutProps) {
  const heroi = tamanho === 'heroi';
  return (
    <div className={cn('grid gap-2 min-w-0', className)} {...resto}>
      <span className="lbl">{rotulo}</span>
      <span
        data-valor
        className={cn(
          'num min-w-0 break-words',
          heroi ? 'text-[clamp(32px,9vw,56px)] leading-none font-medium tracking-tight' : 'text-lg font-medium',
          heroi && tom === 'neutro' ? 'text-primary' : TOM[tom],
        )}
      >
        {prefixo && <small className={cn('mr-2 text-muted-foreground', heroi ? 'text-[0.4em]' : 'text-xs')}>{prefixo}</small>}
        {valor}
      </span>
      {nota && <span className="tag">{nota}</span>}
    </div>
  );
}

/** Faixa de leituras (KPIs): 2 colunas no celular, até 4 em tela larga; divisórias de 1 px. */
export function ReadoutStrip({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('faixa-kpi', className)}>{children}</div>;
}

/* ───────────────────────────── Segmented ───────────────────────────── */

interface SegmentedOption<T> {
  value: T;
  label: React.ReactNode;
  /** Linha pequena sob o rótulo. */
  dica?: string;
  title?: string;
  disabled?: boolean;
}

interface SegmentedProps<T extends string | number> {
  value: T;
  onChange: (v: T) => void;
  options: readonly SegmentedOption<T>[];
  'aria-label': string;
  /** `segmentos` = grade contínua (mockup 02); `chips` = botões soltos que quebram linha. */
  variante?: 'segmentos' | 'chips';
  className?: string;
  /** Prefixo de data-testid nos botões (`${testId}-${value}`). */
  testId?: string;
}

export function Segmented<T extends string | number>({
  value, onChange, options, variante = 'segmentos', className, testId, ...aria
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={aria['aria-label']}
      className={cn(variante === 'segmentos' ? 'segmentos' : 'chips', className)}
      style={variante === 'segmentos' ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map(o => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          title={o.title}
          disabled={o.disabled}
          data-testid={testId ? `${testId}-${o.value}` : undefined}
          onClick={() => onChange(o.value)}
        >
          <span>{o.label}</span>
          {o.dica && <span className="dica">{o.dica}</span>}
        </button>
      ))}
    </div>
  );
}

/* ───────────────────────────── Section ───────────────────────────── */

interface SectionProps {
  /** Número exibido ("01"). */
  n: string;
  titulo: string;
  /** Resumo em uma linha, mostrado quando a seção está fechada. */
  resumo?: string;
  aberta: boolean;
  onAlternar: () => void;
  id: string;
  children: React.ReactNode;
  className?: string;
}

/** Seção numerada e recolhível (mockup 02). O conteúdo só é montado quando aberta. */
export function Section({ n, titulo, resumo, aberta, onAlternar, id, children, className }: SectionProps) {
  return (
    <section className={cn('secao', className)} data-aberta={aberta || undefined} data-secao={id}>
      <h3 className="m-0">
        <button
          type="button"
          id={`${id}-cab`}
          aria-expanded={aberta}
          aria-controls={`${id}-corpo`}
          onClick={onAlternar}
          className="secao-cab"
        >
          <span className="secao-n num" aria-hidden="true">{n}</span>
          <span className="secao-titulo">{titulo}</span>
          <span className="secao-sinal num" aria-hidden="true">{aberta ? '−' : '+'}</span>
          {!aberta && resumo && <span className="secao-resumo num" data-resumo>{resumo}</span>}
        </button>
      </h3>
      {aberta && (
        <div id={`${id}-corpo`} role="region" aria-labelledby={`${id}-cab`} className="secao-corpo">
          {children}
        </div>
      )}
    </section>
  );
}
