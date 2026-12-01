import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import { registerAppOfflineSeeds } from './app/offline/registerAppOfflineSeeds';
import './styles/index.css';

registerAppOfflineSeeds();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

const isProd = Boolean(
  (import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD
);

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && isProd) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Non-fatal in environments restricting service workers
    });
  });
}
