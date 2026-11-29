import { useEffect } from 'react';
import { hapticoToque } from '@/lib/haptico';
import { ligarToqueTatil } from '@/lib/toqueTecla';

/** Monta uma vez (HomePage): realce verde + háptico nos botões táteis. */
export function useToqueTatil(): void {
  useEffect(() => ligarToqueTatil(document, hapticoToque), []);
}
