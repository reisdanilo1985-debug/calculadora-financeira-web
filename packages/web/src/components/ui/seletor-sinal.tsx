import { cn } from '@/lib/utils';
import type { RotulosSinal } from '@/lib/planilhaFluxos';


export const SINAL_FLUXO: RotulosSinal = {
  mais: { curto: 'Entrada', nome: 'Entrada (valor positivo)' },
  menos: { curto: 'Saída', nome: 'Saída (valor negativo)' },
};

/** Dois botões, + e −, com a palavra embaixo quando houver. O escolhido fica marcado também em `aria-pressed`. */
export function SeletorSinal({ negativo, onChange, rotulos, className, 'aria-label': rotulo }: {
  negativo: boolean;
  onChange: (negativo: boolean) => void;
  rotulos?: RotulosSinal;
  className?: string;
  'aria-label': string;
}) {
  const opcoes = [
    { neg: false, simbolo: '+', o: rotulos?.mais ?? { curto: '', nome: 'Positivo' } },
    { neg: true, simbolo: '−', o: rotulos?.menos ?? { curto: '', nome: 'Negativo' } },
  ];
  return (
    <div role="group" aria-label={rotulo} className={cn('segmentos segmentos-compacto segmentos-sinal', className)}>
      {opcoes.map(({ neg, simbolo, o }) => (
        <button key={simbolo} type="button" aria-pressed={negativo === neg} aria-label={o.nome} title={o.nome} onClick={() => onChange(neg)}>
          <span aria-hidden="true" className="simbolo">{simbolo}</span>
          {o.curto && <span aria-hidden="true">{o.curto}</span>}
        </button>
      ))}
    </div>
  );
}
