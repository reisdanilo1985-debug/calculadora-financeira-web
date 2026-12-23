import React, { useEffect, useMemo, useState } from 'react';
import { enterCalcula } from '@/lib/enterCalcula';
import { AlertTriangle, Wand2, Pencil } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { DateInputBR } from '@/components/ui/date-input-br';
import { SeletorSinal } from '@/components/ui/seletor-sinal';
import { digitarComSinal, juntarSinal, separarSinal } from '@/lib/sinalValor';
import { FlowsEditor, FlowRow, linhasVazias } from '@/components/ui/flows-editor';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PremissasSnapshot } from '@/lib/api';
import { formatarNumeroPtBr } from '@/lib/numeroPtBr';
import { CalcDef, FieldDef, erroCampo, erroValorFluxo, origemPremissa } from './calcConfig';

/**
 * Estado do campo → texto exibido. Números (defaults, premissas) saem em pt-BR
 * ("14,4"); o que o usuário digitou é mostrado como está e lido no buildBody
 * pelas regras pt-BR (vírgula decimal, ponto de milhar).
 */
const paraTexto = (v: unknown): string =>
  typeof v === 'number' ? formatarNumeroPtBr(v) : v == null ? '' : String(v);

interface Props {
  calc: CalcDef;
  snapshot: PremissasSnapshot | null;
  loading: boolean;
  /** Corpo para a API e os valores digitados (parâmetros do relatório). */
  onSubmit: (body: Record<string, any>, valores: Record<string, any>) => void;
  /** Entradas mudaram: o erro anterior deixa de valer. */
  onEditar?: () => void;
}

function initialValues(calc: CalcDef): Record<string, any> {
  const v: Record<string, any> = {};
  for (const f of calc.fields) {
    if (f.kind === 'flows') v[f.key] = linhasVazias();
    else v[f.key] = (typeof f.default === 'function' ? f.default() : f.default) ?? '';
  }
  return v;
}

function initialAuto(calc: CalcDef): Record<string, boolean> {
  const a: Record<string, boolean> = {};
  for (const f of calc.fields) if (f.premise) a[f.key] = true;
  return a;
}

export function TesourariaForm({ calc, snapshot, loading, onSubmit, onEditar }: Props) {
  const [values, setValues] = useState<Record<string, any>>(() => initialValues(calc));
  const [auto, setAuto] = useState<Record<string, boolean>>(() => initialAuto(calc));
  /** Campos que já perderam o foco (o erro só aparece depois disso ou ao calcular). */
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [tentouEnviar, setTentouEnviar] = useState(false);

  // Reinicia ao trocar de calculadora
  useEffect(() => {
    setValues(initialValues(calc));
    setAuto(initialAuto(calc));
    setTocados({});
    setTentouEnviar(false);
  }, [calc.nome]);

  const setVal = (key: string, val: any) => { onEditar?.(); setValues(prev => ({ ...prev, [key]: val })); };
  const tocar = (key: string) => setTocados(prev => (prev[key] ? prev : { ...prev, [key]: true }));

  /** Valor a exibir num campo (considera auto-fill da premissa). */
  const displayVal = (f: FieldDef): any => {
    if (f.premise && auto[f.key] && snapshot) {
      const p = f.premise(snapshot, values);
      if (p != null && isFinite(p)) return Number(p.toFixed(4)); // só a exibição; a conta usa o valor inteiro
    }
    return values[f.key];
  };

  /** Botões + e − no campo que aceita negativo; no automático o valor aparece inteiro, sem edição. */
  const comBotaoDeSinal = (f: FieldDef) => !!f.negativo && !(f.premise && auto[f.key]);

  const visibleFields = useMemo(
    () => calc.fields.filter(f => !f.showIf || f.showIf(values)),
    [calc, values]
  );

  /** Valores que o buildBody recebe: premissas em modo auto já resolvidas. */
  const resolverValores = (): Record<string, any> => {
    const merged = { ...values };
    for (const f of calc.fields) {
      if (f.premise && auto[f.key] && snapshot) {
        const p = f.premise(snapshot, values);
        if (p != null && isFinite(p)) merged[f.key] = p;
      }
    }
    return merged;
  };

  /** Erros de leitura pt-BR por campo visível (fluxos: chave `campo.linha`). */
  const validar = (merged: Record<string, any>): Record<string, string> => {
    const e: Record<string, string> = {};
    for (const f of visibleFields) {
      if (f.kind === 'flows') {
        ((merged[f.key] || []) as FlowRow[]).forEach((r, i) => {
          const msg = erroValorFluxo(r.amount);
          if (msg) e[`${f.key}.${i}`] = msg;
        });
      } else {
        const msg = erroCampo(f, merged[f.key]);
        if (msg) e[f.key] = msg;
      }
    }
    return e;
  };

  const erros = validar(resolverValores());
  const erroVisivel = (key: string): string | undefined =>
    tentouEnviar || tocados[key] ? erros[key] : undefined;

  const handleSubmit = () => {
    const merged = resolverValores();
    // Entrada inválida/ambígua bloqueia o envio e aparece no próprio campo.
    if (Object.keys(validar(merged)).length > 0) {
      setTentouEnviar(true);
      return;
    }
    onSubmit(calc.buildBody(merged), merged);
  };

  const toggleAuto = (f: FieldDef) => {
    setAuto(prev => {
      const next = { ...prev, [f.key]: !prev[f.key] };
      // ao passar para manual, semeia o valor atual da premissa
      if (!next[f.key] && f.premise && snapshot) {
        const p = f.premise(snapshot, values);
        if (p != null) setVal(f.key, Number(p.toFixed(6)));
      }
      return next;
    });
  };

  return (
    <div className="space-y-4" onKeyDown={enterCalcula(() => { if (!loading) handleSubmit(); })}>
      {visibleFields.map(f => (
        <div key={f.key} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor={`tes-${f.key}`} className="text-xs text-muted-foreground">
              {f.label}
              {f.optional && <span className="ml-1 text-xs">(opcional)</span>}
            </Label>
            {f.premise && (
              <button
                type="button"
                onClick={() => toggleAuto(f)}
                title={auto[f.key] ? 'Usando premissa automática — clique para editar' : 'Manual — clique para usar premissa'}
                aria-label={`${f.label}: ${auto[f.key] ? 'auto — usando premissa automática' : 'manual — clique para usar a premissa'}`}
                className={`flex items-center gap-1 text-xs px-1.5 py-0.5 rounded transition-colors ${
                  auto[f.key]
                    ? 'text-primary bg-primary/10 border border-primary/20'
                    : 'text-muted-foreground hover:text-foreground border border-white/10'
                }`}
              >
                {auto[f.key] ? <Wand2 className="h-3 w-3" /> : <Pencil className="h-3 w-3" />}
                {auto[f.key] ? 'auto' : 'manual'}
              </button>
            )}
          </div>

          {f.kind === 'select' ? (
            <Select value={String(values[f.key] ?? '')} onValueChange={val => setVal(f.key, val)}>
              <SelectTrigger id={`tes-${f.key}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {f.options!.map(o => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : f.kind === 'date' ? (
            <DateInputBR id={`tes-${f.key}`} value={values[f.key] || ''} onChange={iso => setVal(f.key, iso)} placeholder="dd/mm/aaaa" aria-describedby={erroVisivel(f.key) ? `tes-${f.key}-erro` : undefined} />
          ) : f.kind === 'flows' ? (
            <FlowsEditor
              rows={values[f.key] || []}
              onChange={rows => setVal(f.key, rows)}
              erroLinha={i => erroVisivel(`${f.key}.${i}`)}
              onBlurLinha={i => tocar(`${f.key}.${i}`)}
            />
          ) : (
            // type="text": o type="number" do navegador lê "-10.000" como −10.
            // A leitura pt-BR é feita no buildBody (mesma regra da validação).
            <div className="flex items-center gap-2">
              {comBotaoDeSinal(f) && (
                <SeletorSinal
                  aria-label={`Sinal de ${f.label}`} className="w-24 shrink-0"
                  negativo={separarSinal(values[f.key]).negativo}
                  onChange={n => setVal(f.key, juntarSinal(n, separarSinal(values[f.key]).texto))}
                />
              )}
              <Input
                id={`tes-${f.key}`}
                aria-describedby={erroVisivel(f.key) ? `tes-${f.key}-erro` : undefined}
                type="text"
                inputMode={f.kind === 'numlist' || f.kind === 'valores' ? 'text' : 'decimal'}
                autoComplete="off"
                className="flex-1 min-w-0 font-mono tabular-nums text-base"
                value={comBotaoDeSinal(f) ? separarSinal(values[f.key]).texto : paraTexto(displayVal(f))}
                disabled={!!(f.premise && auto[f.key])}
                onChange={e => setVal(f.key, comBotaoDeSinal(f) ? digitarComSinal(values[f.key], e.target.value) : e.target.value)}
                onBlur={() => tocar(f.key)}
                aria-invalid={erroVisivel(f.key) ? true : undefined}
                placeholder={calc.saida ? undefined : f.help}
              />
            </div>
          )}
          {f.premise && auto[f.key] && (() => {
            const o = origemPremissa(f, snapshot, values);
            return o && (
              <p data-origem={o.fixo ? 'fixo' : 'cotacao'} className={`text-xs flex items-start gap-1 ${o.fixo ? 'text-amber-400' : 'text-muted-foreground'}`}>
                {o.fixo && <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 mt-px shrink-0" />}
                <span>{o.texto}</span>
              </p>
            );
          })()}
          {f.kind !== 'flows' && erroVisivel(f.key) && (
            <p id={`tes-${f.key}-erro`} className="text-xs text-erro">{erroVisivel(f.key)}</p>
          )}
          {f.help && f.kind !== 'numlist' && (
            <p className="text-xs text-muted-foreground">{f.help}</p>
          )}
        </div>
      ))}

      <Button onClick={handleSubmit} disabled={loading} className="w-full mt-2">
        {loading ? 'Calculando…' : 'Calcular'}
      </Button>
    </div>
  );
}
