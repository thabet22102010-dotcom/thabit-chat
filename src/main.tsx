import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if (import.meta.env.DEV && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs
        .filter((reg) => {
          const url = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
          return url.includes('dev-sw.js');
        })
        .forEach((reg) => {
          reg.unregister().catch(() => {});
        });
    })
    .catch(() => {});
}

registerSW({
  immediate: true,
  onNeedReload() {
    // Do not force-reload active chat/call sessions; updated worker applies cleanly on next navigation
  },
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
