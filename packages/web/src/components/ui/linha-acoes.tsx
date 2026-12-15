import * as React from 'react';
import { cn } from '@/lib/utils';

interface LinhaAcoesProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Título (h2/h3/CardTitle…); ocupa a linha e quebra o texto normalmente. */
  titulo: React.ReactNode;
  /** Botões/badges de ação; descem para baixo do título quando não cabem ao lado. */
  acoes?: React.ReactNode;
  /** Abaixo de 640 px, empilha as ações embaixo do título em largura total (padrão: true). */
  empilhar?: boolean;
  tituloClassName?: string;
  acoesClassName?: string;
}

/**
 * Linha de cabeçalho com ações (título + botões). Regra do projeto (REVIEW.md):
 * botões nunca excedem o contêiner; cabeçalhos com ações quebram no celular.
 * Estilos em index.css (.linha-acoes); auditado por tests/e2e/layout-overflow.e2e.ts.
 */
export function LinhaAcoes({ titulo, acoes, empilhar = true, className, tituloClassName, acoesClassName, ...props }: LinhaAcoesProps) {
  return (
    <div className={cn('linha-acoes', empilhar && 'linha-acoes--empilha', className)} {...props}>
      <div className={cn('linha-acoes__titulo', tituloClassName)}>{titulo}</div>
      {acoes != null && acoes !== false && <div className={cn('linha-acoes__acoes', acoesClassName)}>{acoes}</div>}
    </div>
  );
}
