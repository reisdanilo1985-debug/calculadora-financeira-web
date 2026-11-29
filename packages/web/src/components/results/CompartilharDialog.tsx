import React, { useMemo, useState } from 'react';
import { Share2, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import type { CalculationResult } from '@/lib/api';
import type { FormSnapshot } from '@/lib/snapshot';
import { resumirResultado } from '@/lib/resumo';
import {
  LIMITE_LINK, entradasLegiveis, linkDoCalculo, textoCompartilhamento, versaoApp,
} from '@/lib/compartilhar';

interface Props {
  result: CalculationResult;
  snapshot: FormSnapshot;
}

async function copiar(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch { /* cai no plano B */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Compartilhar o resultado: mostra exatamente o que será enviado e só então compartilha ou copia. */
export function CompartilharDialog({ result, snapshot }: Props) {
  const [aviso, setAviso] = useState('');
  const resumo = useMemo(() => resumirResultado(result), [result]);
  const entradas = useMemo(() => entradasLegiveis(snapshot), [snapshot]);
  const versao = versaoApp();
  const linkCompleto = useMemo(() => linkDoCalculo(snapshot, window.location.href, versao), [snapshot, versao]);
  const linkCabe = linkCompleto.length <= LIMITE_LINK;
  const link = linkCabe ? linkCompleto : null;
  const textoComLink = textoCompartilhamento(snapshot, resumo, link, versao);
  const textoSemLink = textoCompartilhamento(snapshot, resumo, null, versao);
  const podeCompartilhar = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const compartilhar = async () => {
    try {
      await navigator.share({ title: 'Correção Financeira', text: textoSemLink, ...(link ? { url: link } : {}) });
      setAviso('Compartilhado.');
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return setAviso('Compartilhamento cancelado.');
      setAviso((await copiar(textoComLink)) ? 'Não foi possível abrir o compartilhamento; resumo copiado.' : 'Não foi possível compartilhar.');
    }
  };
  const copiarResumo = async () => setAviso((await copiar(textoComLink)) ? 'Resumo copiado.' : 'Não foi possível copiar. Selecione o texto acima e copie manualmente.');

  return (
    <Dialog onOpenChange={o => { if (!o) setAviso(''); }}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2" data-testid="abrir-compartilhar">
          <Share2 className="h-4 w-4" aria-hidden="true" /> Compartilhar
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto p-4 sm:p-6" data-testid="compartilhar">
        <DialogHeader>
          <DialogTitle>Compartilhar resultado</DialogTitle>
          <DialogDescription>
            Confira o que será compartilhado. Vão só as entradas usadas neste cálculo (valores e datas incluídos — podem ser sensíveis), o resultado e a versão do app.
            Quem abrir o link verá as entradas preenchidas e terá de tocar em Calcular.
          </DialogDescription>
        </DialogHeader>

        <section aria-label="Entradas compartilhadas" className="painel grid gap-2 p-3" data-testid="compartilhar-previa">
          <h3 className="lbl">Entradas</h3>
          <dl className="memorial num max-h-64 overflow-y-auto" tabIndex={0} aria-label="Entradas (role para ver todas)">
            {entradas.map(i => <div key={i.rotulo}><dt>{i.rotulo}</dt><dd>{i.valor}</dd></div>)}
          </dl>
          <h3 className="lbl mt-2">Resultado</h3>
          <dl className="memorial num">
            <div><dt>{resumo.rotulo}</dt><dd>{resumo.valor}</dd></div>
            {resumo.detalhes.map(d => <div key={d}><dt /><dd>{d}</dd></div>)}
            <div><dt>versão do app</dt><dd>{versao}</dd></div>
          </dl>
          {!linkCabe && (
            <p className="text-xs text-muted-foreground" data-testid="compartilhar-sem-link">
              As entradas são muitas para caber num link: será compartilhado só o resumo.
            </p>
          )}
        </section>

        <div className="flex flex-wrap gap-2">
          {podeCompartilhar && (
            <Button className="gap-2" onClick={() => void compartilhar()} data-testid="compartilhar-enviar">
              <Share2 className="h-4 w-4" aria-hidden="true" /> Compartilhar
            </Button>
          )}
          <Button variant={podeCompartilhar ? 'outline' : 'default'} className="gap-2" onClick={() => void copiarResumo()} data-testid="compartilhar-copiar">
            <Copy className="h-4 w-4" aria-hidden="true" /> Copiar resumo
          </Button>
        </div>
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground" data-testid="compartilhar-aviso">{aviso}</p>
      </DialogContent>
    </Dialog>
  );
}
