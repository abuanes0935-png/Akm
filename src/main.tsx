import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');

function renderBootFallback(message: string) {
  if (!rootEl) return;
  const stillShowingSplash = Boolean(document.getElementById('ab-boot-splash'));
  if (rootEl.childElementCount > 0 && !stillShowingSplash) return;
  const safeMessage = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  rootEl.innerHTML = `
    <div style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0A162E;font-family:'Public Sans','Noto Sans Ethiopic',system-ui,sans-serif;color:#F8FAFC;">
      <div style="max-width:360px;width:100%;background:#0F172A;border:1px solid #1E293B;border-radius:16px;padding:24px;text-align:center;">
        <h1 style="font-size:18px;font-weight:600;margin:0 0 8px;color:#FFFFFF;">ab mobil.com</h1>
        <p style="font-size:13px;color:#CBD5E1;margin:0 0 8px;line-height:1.5;">አፑ ሲከፈት ችግር አጋጥሟል። እንደገና ለመጫን ከታች ያለውን ቁልፍ ይጫኑ።</p>
        <p style="font-size:11px;color:#94A3B8;margin:0 0 16px;word-break:break-word;">${safeMessage}</p>
        <button type="button" onclick="window.__abResetAndReload ? window.__abResetAndReload() : window.location.reload()" style="width:100%;min-height:44px;background:#2563EB;color:#FFFFFF;border:none;border-radius:10px;padding:10px 18px;font-size:13px;font-weight:600;cursor:pointer;">እንደገና ጫን / Reload</button>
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
  __abAppMounted?: boolean;
};

try {
  sessionStorage.removeItem('ab_boot_retry');
} catch {
  // Ignore private-mode storage restrictions
}

// Clean up one-shot cache-bust parameter added by the boot recovery script.
try {
  const current = new URL(window.location.href);
  if (current.searchParams.has('_r')) {
    current.searchParams.delete('_r');
    window.history.replaceState({}, '', current.toString());
  }
} catch {
  // Ignore history errors
}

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
      const inIframe = (() => {
        try {
          return window.self !== window.top;
        } catch {
          return true;
        }
      })();
      const swUrl = isDev ? '/dev-sw.js?dev-sw' : '/sw.js';
      const swScope = '/';

      // Purge legacy precached HTML/manifest and older navigation caches so phones recover from stale white shells.
      if ('caches' in window) {
        const cacheNames = await caches.keys().catch(() => []);
        await Promise.all(
          cacheNames.map(async (name) => {
            if (name === 'ab-pages-v1' || name === 'ab-pages-v2') {
              await caches.delete(name);
              return;
            }
            if (name.includes('workbox-precache') || name.startsWith('ab-pages-')) {
              const cache = await caches.open(name);
              const keys = await cache.keys();
              await Promise.all(
                keys
                  .filter((req) => {
                    const pathname = (() => {
                      try {
                        return new URL(req.url).pathname;
                      } catch {
                        return '';
                      }
                    })();
                    return (
                      req.url.includes('index.html') ||
                      req.url.includes('manifest.webmanifest') ||
                      req.url.includes('__cookie_check') ||
                      pathname === '/'
                    );
                  })
                  .map((req) => cache.delete(req))
              );
            }
          })
        );
      }

      const existing = await navigator.serviceWorker.getRegistrations();
      for (const reg of existing) {
        const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
        const isDevScript = scriptUrl.includes('dev-sw.js');
        if (scriptUrl && isDev !== isDevScript) {
          await reg.unregister().catch(() => {});
        }
      }

      // Unregister/skip dev SW inside embedded preview iframes so partitioned previews cannot leave a stale shell.
      if (isDev && inIframe) {
        await Promise.all(existing.map((reg) => reg.unregister().catch(() => {})));
        return;
      }

      const registration = await navigator.serviceWorker.register(swUrl, {
        scope: swScope,
        type: 'classic',
        updateViaCache: 'none',
      });
      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      registration.addEventListener('updatefound', () => {
        const next = registration.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && registration.waiting) {
            registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        });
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

