import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason instanceof Error ? event.reason.message : String(event.reason ?? '');
    if (reason.toLowerCase().includes('draco') || reason.toLowerCase().includes('abort')) {
      event.preventDefault();
    }
    console.warn('[GlobalGuard] Unhandled promise rejection:', event.reason);
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
