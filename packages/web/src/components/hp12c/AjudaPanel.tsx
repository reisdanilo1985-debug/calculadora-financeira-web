import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ArrowLeft, Play, Search, X } from 'lucide-react';
import { carregarCatalogoAjuda } from '@/lib/ajuda12c/carregar';
import { agruparPorCategoria, buscarAjuda, funcaoEmBreve } from '@/lib/ajuda12c/busca';
import { rotulosDosTokens } from '@/lib/ajuda12c/rotulos';
import type { ItemAjuda } from '@/lib/ajuda12c/tipos';

const PRIMEIROS_PASSOS = [
  'Digite um número e toque em ENTER para empilhar (RPN: primeiro os dois números, depois a operação). Ex.: 2 ENTER 3 + = 5.',
  'Financeiro: digite o valor e toque na tecla da variável (n, i, PV, PMT, FV) para guardá-la; toque na variável logo após outra tecla financeira (n, i, PV, PMT, FV) para calculá-la. Ex.: 100000 PV · 1 i · 360 n · PMT.',
  'i é a taxa por período: se o prazo é em meses, use a taxa mensal. 12× multiplica anos por 12 (n) e g 12÷ divide a taxa anual por 12 (i).',
  'f (laranja) e g (azul-claro) ativam as legendas acima e abaixo das teclas. ON e depois a tecla decimal troca o visor entre o padrão HP (1,234.56) e o brasileiro (1.234,56). BEG (g 7) = pagamentos no início do período; END (g 8) = no fim. CHS troca o sinal: saídas de caixa são negativas.',
  'Não há (ainda): programação (PRGM), títulos (PRICE/YTM), juros simples (INT) e MEM. IRR deixa a taxa em i; AMORT soma as parcelas em n.',
  'O teclado físico funciona: dígitos, + − * /, Enter, Backspace (CLx), f e g. O estado fica salvo só neste aparelho.',
];

type Catalogo = { fase: 'inicial' } | { fase: 'carregando' } | { fase: 'erro' } | { fase: 'pronto'; itens: readonly ItemAjuda[] };

function Teclas({ tokens }: { tokens: readonly string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {rotulosDosTokens(tokens).map((r, i) => (
        <kbd key={i} className="rounded border border-border bg-background/60 px-1.5 py-0.5 text-xs font-mono text-foreground">{r}</kbd>
      ))}
    </span>
  );
}

function Detalhe({ item, onVoltar, onExecutar }: { item: ItemAjuda; onVoltar: () => void; onExecutar: (i: ItemAjuda) => void }) {
  const titulo = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => { titulo.current?.focus({ preventScroll: true }); }, [item.id]);
  return (
    <article data-ajuda-detalhe={item.id} className="mt-3">
      <button type="button" onClick={onVoltar} className="inline-flex min-h-11 items-center gap-1.5 pr-3 text-sm text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Voltar à lista
      </button>
      <h3 ref={titulo} tabIndex={-1} className="text-base font-semibold outline-none">{item.titulo}</h3>
      <p className="text-xs text-muted-foreground">{item.categoria}</p>
      <p className="mt-2 text-sm text-muted-foreground">{item.resumo}</p>
      <p className="mt-2 rounded-md border border-border bg-background/40 p-2 text-sm"><span className="font-medium">Exemplo: </span>{item.exemplo}</p>
      <ol className="mt-3 space-y-2" aria-label="Passo a passo">
        {item.passos.map((p, i) => (
          <li key={i} data-ajuda-passo className="flex gap-3 text-sm">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{i + 1}</span>
            <span className="min-w-0 space-y-1">
              <Teclas tokens={p.teclas} />
              <span className="block text-muted-foreground">{p.texto}{p.visor ? <> Visor: <span className="font-mono text-foreground">{p.visor}</span>.</> : null}</span>
            </span>
          </li>
        ))}
      </ol>
      <p data-ajuda-resultado className="mt-3 rounded-md border border-primary/30 bg-primary/10 p-2 text-sm">
        <span className="font-medium">Resultado esperado: </span>
        visor <span className="font-mono font-semibold">{item.resultado.visor}</span> — {item.resultado.descricao}
      </p>
      {item.referencia && <p className="mt-2 text-xs text-muted-foreground">{item.referencia}</p>}
      <button
        type="button"
        data-ajuda-executar
        onClick={() => onExecutar(item)}
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Play className="h-4 w-4" aria-hidden /> Executar exemplo
      </button>
      <p className="mt-1 text-xs text-muted-foreground">Limpa os registradores da 12C e deixa o visor no formato brasileiro; a ajuda se recolhe para você ver as teclas.</p>
    </article>
  );
}

/**
 * Ajuda da 12C: busca (sem acento, com sinônimos), lista por categoria e detalhe passo a passo com "Executar exemplo".
 * O catálogo é um chunk à parte (import dinâmico ao abrir); o estado (busca, item) sobrevive ao recolhimento durante o exemplo.
 */
export function AjudaPanel({ aberto, onAberto, onExecutar }: { aberto: boolean; onAberto: (v: boolean) => void; onExecutar: (i: ItemAjuda) => void }) {
  const [catalogo, setCatalogo] = React.useState<Catalogo>({ fase: 'inicial' });
  const [consulta, setConsulta] = React.useState('');
  const [itemId, setItemId] = React.useState<string | null>(null);

  const carregar = React.useCallback(() => {
    setCatalogo({ fase: 'carregando' });
    carregarCatalogoAjuda().then((itens) => setCatalogo({ fase: 'pronto', itens }), () => setCatalogo({ fase: 'erro' }));
  }, []);
  React.useEffect(() => {
    if (aberto && (catalogo.fase === 'inicial')) carregar();
  }, [aberto, catalogo.fase, carregar]);

  const itens = catalogo.fase === 'pronto' ? catalogo.itens : null;
  const achados = React.useMemo(() => (itens ? buscarAjuda(itens, consulta) : []), [itens, consulta]);
  const grupos = React.useMemo(() => agruparPorCategoria(achados), [achados]);
  const emBreve = consulta.trim() ? funcaoEmBreve(consulta) : null;
  const item = itens?.find((i) => i.id === itemId) ?? null;

  return (
    <DialogPrimitive.Root open={aberto} onOpenChange={onAberto}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="hp-ajuda fixed inset-x-0 bottom-0 z-[81] mx-auto w-full max-w-2xl overflow-y-auto vidro-modal border-t p-5 outline-none"
        >
          <DialogPrimitive.Title className="text-base font-semibold pr-12">Como usar a 12C</DialogPrimitive.Title>
          <DialogPrimitive.Close aria-label="Fechar ajuda" className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground">
            <X className="h-5 w-5" aria-hidden />
          </DialogPrimitive.Close>

          <details className="mt-2 text-sm text-muted-foreground" data-ajuda-primeiros>
            <summary className="flex min-h-11 cursor-pointer items-center text-foreground">Primeiros passos (RPN, f/g, BEG/END, teclado)</summary>
            <ol className="mt-1 space-y-2">
              {PRIMEIROS_PASSOS.map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </details>

          {!item && (
            <div className="mt-2">
              <label htmlFor="hp-ajuda-busca" className="sr-only">Buscar cálculo ou problema</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  id="hp-ajuda-busca"
                  type="search"
                  value={consulta}
                  onChange={(e) => setConsulta(e.target.value)}
                  onFocus={() => { if (catalogo.fase === 'inicial') carregar(); }}
                  placeholder="financiamento, TIR, amortização…"
                  autoComplete="off"
                  className="h-11 w-full rounded-md border border-border bg-background/60 pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
          )}

          {catalogo.fase === 'carregando' || catalogo.fase === 'inicial' ? (
            <p role="status" className="mt-3 text-sm text-muted-foreground">Carregando os exemplos…</p>
          ) : catalogo.fase === 'erro' ? (
            <div role="alert" className="mt-3 text-sm">
              <p className="text-muted-foreground">Não foi possível carregar os exemplos (sem conexão e ainda sem cópia salva no aparelho).</p>
              <button type="button" onClick={carregar} className="mt-1 min-h-11 text-primary underline underline-offset-4">Tentar de novo</button>
            </div>
          ) : item ? (
            <Detalhe item={item} onVoltar={() => setItemId(null)} onExecutar={onExecutar} />
          ) : (
            <div className="mt-2">
              <p role="status" className="text-xs text-muted-foreground" data-ajuda-contagem>
                {achados.length === 0 ? 'Nenhum cálculo encontrado' : `${achados.length} ${achados.length === 1 ? 'cálculo' : 'cálculos'}`}
              </p>
              {achados.length === 0 && (
                <p data-ajuda-vazio className="mt-2 text-sm text-muted-foreground">
                  {emBreve
                    ? `Nenhum cálculo encontrado: ${emBreve} ainda está “em breve” na 12C deste app, então não há exemplo.`
                    : `Nenhum cálculo encontrado para “${consulta.trim()}”. Tente outra palavra (ex.: prestação, TIR, depreciação).`}
                </p>
              )}
              {grupos.map((g) => (
                <section key={g.categoria} aria-label={g.categoria} className="mt-3" data-ajuda-grupo>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.categoria}</h3>
                  <ul className="mt-1 divide-y divide-border/60">
                    {g.itens.map((i) => (
                      <li key={i.id}>
                        <button
                          type="button"
                          data-ajuda-item={i.id}
                          onClick={() => setItemId(i.id)}
                          className="flex min-h-11 w-full flex-col justify-center py-1.5 text-left hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <span className="text-sm font-medium">{i.titulo}</span>
                          <span className="text-xs text-muted-foreground">{i.resumo}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
            Calculadora independente, inspirada no funcionamento das financeiras RPN clássicas: emulador não afiliado à Hewlett-Packard e não é um produto da HP. Cálculos conferidos contra fórmulas independentes; arredondamentos podem diferir de um aparelho físico.
          </p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
