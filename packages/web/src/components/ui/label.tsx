import * as React from "react"
import * as LabelPrimitive from "@radix-ui/react-label"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const labelVariants = cva(
  "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
)

/** Controles que um <label> pode rotular (e que ainda não tenham nome acessível próprio). */
const CONTROLES =
  "input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea, button[role=combobox]"

/**
 * Associa o rótulo ao primeiro controle que o segue dentro do mesmo contêiner (`<div>` do campo),
 * criando o `id` quando faltar. Assim todo `<Label>` da aplicação vira um `<label for>` real sem
 * depender de cada tela lembrar de passar `htmlFor` (o padrão do app é `<div><Label/><controle/></div>`).
 * Não mexe em controles que já têm rótulo (`labels`, `aria-label`, `aria-labelledby`).
 */
function useAssociarControle(
  ref: React.RefObject<HTMLElement>,
  explicito: string | undefined,
  alvoId: React.MutableRefObject<string | undefined>,
) {
  const auto = React.useId()
  // Sem deps: reavalia a cada render (o controle pode aparecer depois do rótulo).
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el || explicito) return
    const pai = el.parentElement
    if (!pai) return
    const candidatos = Array.from(pai.querySelectorAll<HTMLElement>(CONTROLES)).filter(
      c => el.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING && !el.contains(c),
    )
    const livre = candidatos.find(
      c =>
        !(c as HTMLInputElement).labels?.length ||
        (c.id && c.id === alvoId.current),
    )
    if (!livre || livre.getAttribute("aria-label") || livre.getAttribute("aria-labelledby")) return
    if (!livre.id) livre.id = `${auto}-campo`
    if (alvoId.current !== livre.id) {
      alvoId.current = livre.id
      el.setAttribute("for", livre.id)
    }
  })
}

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> &
    VariantProps<typeof labelVariants>
>(({ className, htmlFor, ...props }, ref) => {
  const interno = React.useRef<HTMLLabelElement | null>(null)
  const alvoId = React.useRef<string | undefined>(undefined)
  useAssociarControle(interno, htmlFor, alvoId)
  return (
    <LabelPrimitive.Root
      ref={node => {
        interno.current = node
        if (typeof ref === "function") ref(node)
        else if (ref) (ref as React.MutableRefObject<typeof node>).current = node
      }}
      htmlFor={htmlFor}
      className={cn(labelVariants(), className)}
      {...props}
    />
  )
})
Label.displayName = LabelPrimitive.Root.displayName

export { Label }
