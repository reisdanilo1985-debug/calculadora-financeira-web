import * as React from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { fmtNum } from '@/lib/formatacao';
import { lerCampo, formatarNumeroPtBr, type TipoCampo } from '@/lib/numeroPtBr';

/**
 * Campo numérico pt-BR (substitui `<input type="number">` e `NumericFormat`).
 * Regras de leitura (vírgula/ponto, ambiguidade "1.234", colar, sinais, limites)
 * vivem em `lib/numeroPtBr.ts#lerCampo` — aqui só há estado de digitação.
 *
 *  - `type="text"` + `inputMode` decimal (ou numeric p/ inteiros): teclado numérico no celular.
 *    Campos que aceitam negativo usam inputMode="text" (o teclado decimal do iOS não tem "−").
 *  - Fonte ≥ 16 px (evita zoom automático do iOS).
 *  - `value`/`onValueChange`: número ou `undefined` (vazio). Entrada inválida/fora do limite
 *    emite `undefined` por padrão (legado) ou, com `bloquearInvalido`, `NaN` — estado distinto de
 *    vazio e de zero, que o formulário usa para bloquear o envio (mesmo com a seção recolhida,
 *    pois o NaN fica no estado do formulário e o campo o mostra como inválido ao remontar).
 *    A mensagem aparece abaixo do campo ao sair dele e é lida por `aria-describedby`.
 *  - `prefixo` (ex.: "R$ ") + tipo monetário: ao sair do campo, mostra "R$ 1.234,56";
 *    ao focar, volta ao texto editável "1234,56".
 */
export interface NumberFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'defaultValue' | 'prefix'> {
  value: number | null | undefined | '';
  onValueChange: (valor: number | undefined) => void;
  tipo?: TipoCampo;
  min?: number;
  max?: number;
  negativo?: boolean;
  /** Prefixo de exibição fora do foco (só tipo monetário): "R$ ", "USD ". */
  prefixo?: string;
  /** Entrada inválida emite NaN (em vez de undefined); `value` NaN é exibido como inválido. */
  bloquearInvalido?: boolean;
  /** Classes do contêiner (ex.: "flex-1" dentro de uma linha flex). */
  wrapperClassName?: string;
}

/** Valor do estado → prop `value` do campo preservando NaN (inválido); 0/undefined viram vazio. */
export const valorCampo = (v: number | null | undefined): number | '' =>
  typeof v === 'number' && Number.isNaN(v) ? NaN : v || '';

const numeroOuUndef = (v: NumberFieldProps['value']) =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

export const NumberField = React.forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { value, onValueChange, tipo = 'taxa', min, max, negativo = false, prefixo, bloquearInvalido = false, className, wrapperClassName, onBlur, onFocus, id, ...resto },
  ref,
) {
  const moeda = prefixo && /^\s*(US\$|USD)/i.test(prefixo) ? 'USD' : 'BRL';
  const cfg = { tipo, min, max, negativo, moeda } as const;
  const externo = numeroOuUndef(value);
  const externoInvalido = typeof value === 'number' && Number.isNaN(value);
  const [rascunho, setRascunho] = React.useState<string>(() => (externo === undefined ? '' : formatarNumeroPtBr(externo)));
  const [focado, setFocado] = React.useState(false);
  const [tocado, setTocado] = React.useState(false);
  const idAuto = React.useId();
  const idErro = `${id ?? idAuto}-erro`;

  // Ao entrar no campo, seleciona tudo: digitar substitui o valor em vez de juntar números.
  // Depois da troca do texto formatado pelo editável (o React reposiciona o cursor no fim).
  const campo = React.useRef<HTMLInputElement | null>(null);
  const selecionar = React.useRef(false);
  /** O foco veio de um clique: o soltar do mouse não pode desfazer a seleção. */
  const viaMouse = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!focado || !selecionar.current) return;
    selecionar.current = false;
    if (campo.current?.value) campo.current.select();
  }, [focado]);

  const leitura = lerCampo(rascunho, cfg);
  const lido = leitura.tipo === 'ok' ? leitura.valor : undefined;

  // Valor mudou por fora (reset do formulário, defaults): ressincroniza o texto.
  // 0 e vazio são equivalentes para quem passa `valor || ''`.
  React.useEffect(() => {
    const igual = externo === lido || ((externo === undefined || externo === 0) && (lido === undefined || lido === 0));
    if (!igual) {
      setRascunho(externo === undefined ? '' : formatarNumeroPtBr(externo));
      setTocado(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externo]);

  // NaN vindo do estado sem texto digitado (campo remontado): mostra erro genérico
  const erroExterno = externoInvalido && leitura.tipo !== 'erro';
  const mostrarErro = !focado && ((tocado && leitura.tipo === 'erro') || erroExterno);
  const mensagemErro = leitura.tipo === 'erro' ? leitura.mensagem : 'Valor inválido — corrija ou limpe o campo.';
  const aviso = leitura.tipo === 'ok' ? leitura.aviso : undefined;
  const idAviso = `${id ?? idAuto}-aviso`;
  const exibido =
    !focado && tipo === 'monetario' && prefixo !== undefined && lido !== undefined
      ? `${prefixo}${fmtNum(lido, 2)}`
      : rascunho;

  return (
    <div className={cn('min-w-0', wrapperClassName)}>
      <Input
        {...resto}
        ref={(el) => {
          campo.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        id={id}
        type="text"
        inputMode={tipo === 'inteiro' ? (negativo ? 'text' : 'numeric') : negativo ? 'text' : 'decimal'}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={exibido}
        aria-invalid={mostrarErro || undefined}
        aria-describedby={mostrarErro ? idErro : aviso ? idAviso : resto['aria-describedby']}
        className={cn('text-base', mostrarErro && 'border-erro-borda', className)}
        onFocus={(e) => {
          setFocado(true);
          selecionar.current = true;
          onFocus?.(e);
        }}
        onMouseDown={(e) => {
          viaMouse.current = !focado;
          resto.onMouseDown?.(e);
        }}
        onMouseUp={(e) => {
          if (viaMouse.current) { viaMouse.current = false; e.preventDefault(); }
          resto.onMouseUp?.(e);
        }}
        onChange={(e) => {
          const texto = e.target.value;
          setRascunho(texto);
          const r = lerCampo(texto, cfg);
          onValueChange(r.tipo === 'ok' ? r.valor : r.tipo === 'erro' && bloquearInvalido ? NaN : undefined);
        }}
        onBlur={(e) => {
          setFocado(false);
          viaMouse.current = false;
          setTocado(true);
          onBlur?.(e);
        }}
      />
      {mostrarErro && (
        <p id={idErro} className="mt-1 text-xs text-erro">
          {mensagemErro}
        </p>
      )}
      {!mostrarErro && aviso && (
        <p id={idAviso} className="mt-1 text-xs text-muted-foreground">
          {aviso}
        </p>
      )}
    </div>
  );
});
