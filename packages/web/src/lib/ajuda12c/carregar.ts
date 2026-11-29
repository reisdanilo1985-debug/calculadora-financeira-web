import type { ItemAjuda } from './tipos';

/** Catálogo sob demanda: vira um chunk separado (precache do PWA → funciona offline). */
export async function carregarCatalogoAjuda(): Promise<readonly ItemAjuda[]> {
  return (await import('./catalogo')).CATALOGO_AJUDA;
}
