import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { criarModoPaisagem, modoPaisagemGlobal, type AmbienteModo, type ModoPaisagem } from '@/lib/modoPaisagem';

/**
 * Estado do modo paisagem (tela cheia + giro). Sem argumento usa a instância global do app; com
 * `ambiente` (mocks) cria uma própria. Ao desmontar o último consumidor, destrava a orientação e sai
 * da tela cheia (a saída é adiada por um tick: o StrictMode monta→desmonta→monta e não pode sair à toa).
 */
export function useModoPaisagem(ambiente?: AmbienteModo | null) {
  const modo: ModoPaisagem = useMemo(() => (ambiente === undefined ? modoPaisagemGlobal() : criarModoPaisagem(ambiente)), [ambiente]);
  const estado = useSyncExternalStore(modo.assinar, modo.getEstado, modo.getEstado);
  useEffect(() => {
    montados.set(modo, (montados.get(modo) ?? 0) + 1);
    return () => {
      montados.set(modo, (montados.get(modo) ?? 1) - 1);
      setTimeout(() => { if (!(montados.get(modo) ?? 0)) modo.sair(); }, 0);
    };
  }, [modo]);
  return { ...estado, entrar: modo.entrar, sair: modo.sair, continuarSemTelaCheia: modo.continuarSemTelaCheia };
}

/** Consumidores montados por instância (contagem de referências). */
const montados = new WeakMap<ModoPaisagem, number>();
