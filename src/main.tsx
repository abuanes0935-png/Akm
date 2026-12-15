import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');

function renderBootFallback(message: string) {
  if (!rootEl || rootEl.childElementCount > 0) return;
  rootEl.innerHTML = `
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#f8fafc;font-family:system-ui,sans-serif;color:#0f172a;">
      <div style="max-width:420px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;text-align:center;">
        <h1 style="font-size:18px;font-weight:600;margin:0 0 8px;">ab mobil.com</h1>
        <p style="font-size:13px;color:#475569;margin:0 0 16px;word-break:break-word;">${message.replace(/</g, '&lt;')}</p>
        <button onclick="window.location.reload()" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:10px 18px;font-size:13px;font-weight:500;cursor:pointer;">Reload Application</button>
      </div>
    </div>
  `;
}

window.addEventListener('error', (event) => {
  renderBootFallback(event.message || 'Application failed to load.');
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason instanceof Error ? event.reason.message : String(event.reason || 'Unexpected startup error.');
  renderBootFallback(reason);
});

try {
  if (rootEl) {
    createRoot(rootEl).render(<App />);
  }
} catch (error) {
  renderBootFallback(error instanceof Error ? error.message : 'Unable to start application.');
}

