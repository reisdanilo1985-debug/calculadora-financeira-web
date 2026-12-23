import React, { Suspense, lazy, useEffect, useState } from 'react';
import { OfflineBanner } from './components/pwa/OfflineBanner';
import { UpdateToast } from './components/pwa/UpdateToast';
import { AbaSkeleton } from './components/ui/aba-skeleton';
import { semQuery } from './lib/compartilhar';

const HomePage = lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.LandingPage })));

/** Service worker só existe no build de produção (ou em dev com VITE_PWA_DEV=1). */
const PWA_ENABLED = import.meta.env.PROD || import.meta.env.VITE_PWA_DEV === '1';

/** Abas válidas do terminal (HomePage). */
const VALID_TABS = new Set([
  'calculadora',
  'comparador',
  'cambio',
  'ptax',
  'tesouraria',
  'contabil',
  'opcoes',
  'wacc',
  'aposentadoria',
  'indices',
  'hp12c',
]);

interface Route {
  page: 'landing' | 'app';
  tab?: string;
}

/** Resolve a rota a partir do hash: `#/` → landing; `#/app` ou `#/app/:tab` → terminal. */
function parseHash(): Route {
  // remove "#/" inicial e a query (links de compartilhamento: #/app/calculadora?d=…)
  const hash = semQuery(window.location.hash).replace(/^#\/?/, '');
  if (hash === 'app' || hash.startsWith('app/')) {
    const tab = hash.split('/')[1];
    return { page: 'app', tab: tab && VALID_TABS.has(tab) ? tab : undefined };
  }
  return { page: 'landing' };
}

export default function App() {
  const [route, setRoute] = useState<Route>(parseHash);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (route.page === 'landing') document.title = 'Correção Financeira | Plataforma Profissional';
  }, [route.page]);

  const navigateToApp = (view: string) => {
    window.location.hash = `#/app/${VALID_TABS.has(view) ? view : 'calculadora'}`;
  };

  return (
    <>
      <Suspense fallback={<AbaSkeleton />}>
        {route.page === 'app' ? <HomePage initialTab={route.tab} /> : <LandingPage onNavigate={navigateToApp} />}
      </Suspense>
      <OfflineBanner />
      {PWA_ENABLED && <UpdateToast />}
    </>
  );
}
