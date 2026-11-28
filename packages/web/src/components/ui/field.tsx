import * as React from "react"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

interface FieldProps {
  /** Texto do rótulo (visível). */
  label: React.ReactNode
  /** Texto de apoio abaixo do campo (lido por aria-describedby). */
  hint?: React.ReactNode
  /** Mensagem de erro (role=alert, token `erro`, aria-invalid no controle). */
  error?: React.ReactNode
  className?: string
  labelClassName?: string
  /** Recebe os atributos de acessibilidade para espalhar no controle. */
  children: (a11y: {
    id: string
    "aria-invalid"?: true
    "aria-describedby"?: string
  }) => React.ReactNode
}

/**
 * Primitivo de campo: rótulo + controle + dica/erro, com `id`, `aria-invalid` e
 * `aria-describedby` ligados. Uso: `<Field label="Taxa">{p => <NumberField {...p} … />}</Field>`.
 */
export function Field({ label, hint, error, className, labelClassName, children }: FieldProps) {
  const id = React.useId()
  const idMsg = `${id}-msg`
  const msg = error ?? hint
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className={labelClassName}>{label}</Label>
      {children({
        id,
        ...(error ? { "aria-invalid": true as const } : {}),
        ...(msg ? { "aria-describedby": idMsg } : {}),
      })}
      {msg && (
        <p
          id={idMsg}
          role={error ? "alert" : undefined}
          className={cn("text-xs", error ? "text-erro" : "text-muted-foreground")}
        >
          {msg}
        </p>
      )}
    </div>
  )
}
