import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initPwaInstallListener } from './hooks/usePwaInstall';
import { dataService } from './services/dataService';

initPwaInstallListener();

if (typeof window !== 'undefined') {
  // Evita tela branca se um chunk antigo expirar durante atualização de deploy/Service Worker
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    const key = 'foc_preload_reloaded';
    if (!window.sessionStorage.getItem(key)) {
      window.sessionStorage.setItem(key, '1');
      window.location.reload();
    }
  });

  window.addEventListener('error', (event) => {
    void dataService.logActivity('erro', event.message || 'Erro inesperado no cliente', {
      source: event.filename,
      line: event.lineno,
    });
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason =
      event.reason instanceof Error ? event.reason.message : String(event.reason ?? 'Promise rejeitada');
    void dataService.logActivity('erro', reason.slice(0, 160), { kind: 'unhandledrejection' });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
