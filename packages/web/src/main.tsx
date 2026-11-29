import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { agendarAquecimento } from './lib/aquecerCache';
import { iniciarEfeitos } from './lib/efeitos';

iniciarEfeitos();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (import.meta.env.PROD) agendarAquecimento();
