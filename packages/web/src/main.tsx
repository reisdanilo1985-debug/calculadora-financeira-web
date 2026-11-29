import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { agendarAquecimento } from './lib/aquecerCache';
import { iniciarEfeitos } from './lib/efeitos';

// Atalho de caminho: /hp12c abre a aba 12C (a rota real é o hash; vercel.json já reescreve tudo para index.html)
if (window.location.pathname === '/hp12c') window.history.replaceState(null, '', '/#/app/hp12c');

iniciarEfeitos();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (import.meta.env.PROD) agendarAquecimento();
