import React, { useEffect, useState } from 'react';
import { History, RotateCcw, Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import {
  LIMITE_HISTORICO, aoFalharHistorico, aoMudarHistorico, apagarDoHistorico, limparHistorico, listarHistorico, type EntradaHistorico,
} from '@/lib/historico';
import type { FormSnapshot } from '@/lib/snapshot';

interface Props {
  /** Preenche o formulário e calcula de novo. */
  onReabrir: (s: FormSnapshot) => void;
  /** Só preenche o formulário (para editar antes de calcular). */
  onDuplicar: (s: FormSnapshot) => void;
}

const quando = (ms: number) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Histórico local de cálculos: reabrir, duplicar, apagar um e limpar tudo. Dados só neste aparelho. */
export function HistoricoDialog({ onReabrir, onDuplicar }: Props) {
  const [aberto, setAberto] = useState(false);
  const [lista, setLista] = useState<EntradaHistorico[]>([]);
  const [confirmaLimpar, setConfirmaLimpar] = useState(false);

  const [falha, setFalha] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    const carregar = () => { void listarHistorico().then(l => { if (vivo) setLista(l); }); };
    carregar();
    const sair = aoMudarHistorico(() => { setFalha(null); carregar(); });
    const sairFalha = aoFalharHistorico(setFalha);
    return () => { vivo = false; sair(); sairFalha(); };
  }, []);

  const fechar = () => { setAberto(false); setConfirmaLimpar(false); };

  return (
    <Dialog open={aberto} onOpenChange={o => { setAberto(o); if (!o) setConfirmaLimpar(false); }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" data-testid="abrir-historico" className="gap-1.5">
          <History className="h-4 w-4" aria-hidden="true" />
          Histórico{lista.length > 0 && <span className="num" data-testid="historico-contagem">({lista.length})</span>}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto p-4 sm:p-6" data-testid="historico">
        <DialogHeader>
          <DialogTitle>Histórico de cálculos</DialogTitle>
          <DialogDescription>
            Salvo só neste aparelho: nada é enviado a servidor. Guarda os últimos {LIMITE_HISTORICO} cálculos e funciona offline.
          </DialogDescription>
        </DialogHeader>

        {falha && <p role="alert" data-testid="historico-falha" className="text-sm text-erro">{falha}</p>}
        {falha && <p role="alert" data-testid="historico-falha" className="text-sm text-erro">{falha}</p>}
        {lista.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="historico-vazio">
            Nenhum cálculo ainda. Cada cálculo bem-sucedido aparece aqui.
          </p>
        ) : (
          <ul className="grid gap-2" aria-label="Cálculos salvos">
            {lista.map(e => (
              <li key={e.id} data-testid="historico-item" className="painel grid gap-2 p-3">
                <div className="min-w-0">
                  <div className="lbl">{e.titulo}</div>
                  <div className="num mt-1 text-sm [overflow-wrap:anywhere]">{e.resumo}</div>
                  <div className="tag mt-1">{quando(e.criadoEm)}{e.appVersion ? ` · v${e.appVersion}` : ''}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="gap-1.5" data-testid="historico-reabrir"
                    onClick={() => { onReabrir(e.snapshot); fechar(); }}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reabrir
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5" data-testid="historico-duplicar"
                    onClick={() => { onDuplicar(e.snapshot); fechar(); }}>
                    <Copy className="h-4 w-4" aria-hidden="true" /> Duplicar
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5 text-erro border-erro/60" data-testid="historico-apagar"
                    aria-label={`Apagar cálculo de ${quando(e.criadoEm)}`}
                    onClick={() => { void apagarDoHistorico(e.id); }}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Apagar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {lista.length > 0 && (
          <div className="flex justify-end">
            {confirmaLimpar ? (
              <div className="flex gap-2" role="group" aria-label="Confirmar limpeza">
                <Button size="sm" variant="outline" onClick={() => setConfirmaLimpar(false)}>Cancelar</Button>
                <Button size="sm" data-testid="historico-limpar-confirmar" onClick={() => { void limparHistorico(); setConfirmaLimpar(false); }}>
                  Apagar todos ({lista.length})
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" data-testid="historico-limpar" onClick={() => setConfirmaLimpar(true)}>
                Limpar tudo
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
