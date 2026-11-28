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
 *  - `value`/`onValueChange`: número ou `undefined` (vazio OU entrada inválida/fora do limite;
 *    a mensagem aparece abaixo do campo ao sair dele e é lida por `aria-describedby`).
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
  /** Classes do contêiner (ex.: "flex-1" dentro de uma linha flex). */
  wrapperClassName?: string;
}

const numeroOuUndef = (v: NumberFieldProps['value']) =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

export const NumberField = React.forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { value, onValueChange, tipo = 'taxa', min, max, negativo = false, prefixo, className, wrapperClassName, onBlur, onFocus, id, ...resto },
  ref,
) {
  const cfg = { tipo, min, max, negativo };
  const externo = numeroOuUndef(value);
  const [rascunho, setRascunho] = React.useState<string>(() => (externo === undefined ? '' : formatarNumeroPtBr(externo)));
  const [focado, setFocado] = React.useState(false);
  const [tocado, setTocado] = React.useState(false);
  const idAuto = React.useId();
  const idErro = `${id ?? idAuto}-erro`;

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

  const mostrarErro = tocado && !focado && leitura.tipo === 'erro';
  const exibido =
    !focado && tipo === 'monetario' && prefixo !== undefined && lido !== undefined
      ? `${prefixo}${fmtNum(lido, 2)}`
      : rascunho;

  return (
    <div className={cn('min-w-0', wrapperClassName)}>
      <Input
        {...resto}
        ref={ref}
        id={id}
        type="text"
        inputMode={tipo === 'inteiro' ? (negativo ? 'text' : 'numeric') : negativo ? 'text' : 'decimal'}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={exibido}
        aria-invalid={mostrarErro || undefined}
        aria-describedby={mostrarErro ? idErro : resto['aria-describedby']}
        className={cn('text-base', mostrarErro && 'border-erro-borda', className)}
        onFocus={(e) => {
          setFocado(true);
          onFocus?.(e);
        }}
        onChange={(e) => {
          const texto = e.target.value;
          setRascunho(texto);
          const r = lerCampo(texto, cfg);
          onValueChange(r.tipo === 'ok' ? r.valor : undefined);
        }}
        onBlur={(e) => {
          setFocado(false);
          setTocado(true);
          onBlur?.(e);
        }}
      />
      {mostrarErro && leitura.tipo === 'erro' && (
        <p id={idErro} className="mt-1 text-xs text-erro">
          {leitura.mensagem}
        </p>
      )}
    </div>
  );
});
