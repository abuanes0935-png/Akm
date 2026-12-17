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

interface EarlyBeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const pwaWindow = window as Window & {
  __abDeferredInstallPrompt?: EarlyBeforeInstallPromptEvent | null;
};

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  pwaWindow.__abDeferredInstallPrompt = event as EarlyBeforeInstallPromptEvent;
});

window.addEventListener('appinstalled', () => {
  pwaWindow.__abDeferredInstallPrompt = null;
});

if ('serviceWorker' in navigator) {
  const registerPwaWorker = async () => {
    try {
      const isDev = import.meta.env.DEV;
      const swUrl = isDev ? '/dev-sw.js?dev-sw' : './sw.js';
      const swScope = isDev ? '/' : './';
      const existing = await navigator.serviceWorker.getRegistrations();
      for (const reg of existing) {
        const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
        const isDevScript = scriptUrl.includes('dev-sw.js');
        if (scriptUrl && isDev !== isDevScript) {
          await reg.unregister().catch(() => {});
        }
      }
      const registration = await navigator.serviceWorker.register(swUrl, {
        scope: swScope,
        type: 'classic',
        updateViaCache: 'none',
      });
      void registration.update().catch(() => {});
    } catch {
      // Ignore registration failures inside restricted embedded previews
    }
  };
  if (document.readyState === 'complete') {
    void registerPwaWorker();
  } else {
    window.addEventListener('load', () => void registerPwaWorker(), { once: true });
  }
}

try {
  if (rootEl) {
    createRoot(rootEl).render(<App />);
  }
} catch (error) {
  renderBootFallback(error instanceof Error ? error.message : 'Unable to start application.');
}

