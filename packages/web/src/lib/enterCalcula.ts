import type React from 'react';

/** Enter dentro de um campo de texto do formulário calcula (botões, listas e áreas de texto seguem o padrão). */
export function deveCalcular(e: { key: string; target: EventTarget | null; defaultPrevented?: boolean; repeat?: boolean; nativeEvent?: { isComposing?: boolean } }): boolean {
  if (e.key !== 'Enter' || e.defaultPrevented || e.repeat || e.nativeEvent?.isComposing) return false;
  const alvo = e.target as { tagName?: string; type?: string } | null;
  return alvo?.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'file', 'date'].includes(alvo.type ?? 'text');
}

export const enterCalcula = (calcular: () => void) => (e: React.KeyboardEvent) => {
  if (!deveCalcular(e)) return;
  e.preventDefault();
  calcular();
};
