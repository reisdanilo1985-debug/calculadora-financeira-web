/**
 * Aquecimento do cache de runtime do SW: baixa, em ociosidade, os chunks pesados que várias abas
 * usam (recharts) e que ficam fora do precache. Só com SW ativo, conexão presente e sem "economia de dados".
 * Falhas são ignoradas (é otimização; o chunk é buscado normalmente quando a aba precisar).
 */
export async function aquecerCache(): Promise<void> {
  if (!('serviceWorker' in navigator) || !navigator.onLine) return;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (conn?.saveData) return;
  try {
    await navigator.serviceWorker.ready;
    const resp = await fetch('/warm.json', { cache: 'no-cache' });
    if (!resp.ok) return;
    const lista: unknown = await resp.json();
    if (!Array.isArray(lista)) return;
    for (const url of lista) {
      if (typeof url === 'string' && /^\/assets\/[\w.-]+\.js$/.test(url)) await fetch(url);
    }
  } catch {
    /* offline ou SW indisponível */
  }
}

/** Agenda o aquecimento para depois do carregamento inicial (não compete com LCP/TBT). */
export function agendarAquecimento(): void {
  const iniciar = () => {
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (ric) ric(() => void aquecerCache(), { timeout: 10000 });
    else setTimeout(() => void aquecerCache(), 4000);
  };
  if (document.readyState === 'complete') setTimeout(iniciar, 3000);
  else window.addEventListener('load', () => setTimeout(iniciar, 3000), { once: true });
}
