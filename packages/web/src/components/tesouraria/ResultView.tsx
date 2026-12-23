import React from 'react';
import { exibirSeData } from '@/lib/utils';
import { formatarSaida, rotuloSaida } from '@/lib/saidaCalculo';
import type { Saida } from './calcConfig';

/** Formata número no padrão pt-BR com até 6 casas; milhares para valores grandes. */
function fmt(n: number): string {
  if (!isFinite(n)) return '—';
  const abs = Math.abs(n);
  const decimals = abs >= 1000 ? 2 : abs >= 1 ? 4 : 6;
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
}

/** Rótulos pt-BR de chaves de texto que o humanize não acentua. */
const ROTULOS: Record<string, string> = {
  convencao: 'Convenção',
  alertaTirMultipla: 'Alerta — TIR múltipla',
  criterioVeredito: 'Critério do veredito',
};

/** Textos acima deste tamanho (convenções, alertas) saem como nota de largura total, não como card da grade. */
const TEXTO_LONGO = 40;

function humanize(key: string): string {
  if (ROTULOS[key]) return ROTULOS[key];
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, c => c.toUpperCase())
    .replace(/\bAa\b/, 'a.a.')
    .trim();
}

function Table({ rows, chave, saida }: { rows: Record<string, any>[]; chave: string; saida?: Saida }) {
  if (!rows.length) return null;
  const cols = Object.keys(rows[0]).filter(c => !saida || saida[`${chave}.${c}`]);
  const tipo = (c: string) => saida?.[`${chave}.${c}`]?.[1];
  const aDireita = (c: string) => !!saida && tipo(c) !== 'texto' && tipo(c) !== 'data';
  return (
    <div className="overflow-x-auto rounded-md border border-white/5">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr className="border-b border-white/10 bg-white/5">
            {cols.map(c => (
              <th key={c} className={`px-3 py-2 font-semibold text-muted-foreground whitespace-nowrap ${aDireita(c) ? 'text-right' : 'text-left'}`}>
                {saida ? rotuloSaida(saida, `${chave}.${c}`) : humanize(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 400).map((r, i) => (
            <tr key={i} className="border-b border-white/5 hover:bg-white/5">
              {cols.map(c => (
                <td key={c} className={`px-3 py-1.5 ${aDireita(c) ? 'text-right whitespace-nowrap' : 'min-w-[5.5rem]'}`}>
                  {tipo(c) ? formatarSaida(r[c], tipo(c)!) : typeof r[c] === 'number' ? fmt(r[c]) : exibirSeData(String(r[c]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 400 && (
        <div className="px-3 py-2 text-xs text-muted-foreground">… {rows.length - 400} linhas omitidas.</div>
      )}
    </div>
  );
}

/** Renderiza recursivamente o objeto de resultado do calculador. */
export function ResultView({ result, saida }: { result: any; saida?: Saida }) {
  if (result == null) return null;

  const scalars: [string, any][] = [];
  const notas: [string, string][] = [];
  const blocks: React.ReactNode[] = [];

  // Com rótulos declarados, a ordem é a do cálculo; sem eles, a do motor.
  const entradas: [string, any][] = saida ? Object.keys(saida).filter(k => !k.includes('.')).map(k => [k, result[k]]) : Object.entries(result);
  const rotulo = (k: string) => (saida ? rotuloSaida(saida, k) : humanize(k));
  for (const [key, value] of entradas) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      if (value.length && typeof value[0] === 'object') {
        blocks.push(
          <div key={key} className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground/80">{rotulo(key)}</h4>
            <Table rows={value as Record<string, any>[]} chave={key} saida={saida} />
          </div>
        );
      }
    } else if (typeof value === 'object') {
      blocks.push(
        <div key={key} className="space-y-2">
          <h4 className="text-sm font-semibold text-foreground/80">{humanize(key)}</h4>
          <div className="rounded-md border border-white/5 p-3">
            <ResultView result={value} />
          </div>
        </div>
      );
    } else if (typeof value === 'string' && value.length > TEXTO_LONGO) {
      notas.push([key, value]);
    } else {
      scalars.push([key, value]);
    }
  }

  return (
    <div className="space-y-5">
      {scalars.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {scalars.map(([k, v]) => (
            <div key={k} className="rounded-md border border-white/5 bg-white/5 px-3 py-2">
              <div className="text-xs text-muted-foreground">{rotulo(k)}</div>
              <div className="text-sm font-semibold tabular-nums text-foreground mt-0.5">
                {saida?.[k] ? formatarSaida(v, saida[k][1]) : typeof v === 'number' ? fmt(v) : exibirSeData(String(v))}
              </div>
            </div>
          ))}
        </div>
      )}
      {notas.map(([k, v]) => (
        <div key={k} className="rounded-md border border-white/5 bg-white/5 p-3">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{rotulo(k)}</div>
          <p className="text-xs text-foreground/80 mt-1 leading-relaxed break-words">{v}</p>
        </div>
      ))}
      {blocks}
    </div>
  );
}
