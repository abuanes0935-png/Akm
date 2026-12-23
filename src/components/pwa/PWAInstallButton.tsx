import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, ExternalLink, MoreVertical, Share, X } from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { BrandLogo } from '../ui/BrandLogo';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'login';
  showAlways?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  showAlways = false,
}) => {
  const { language } = useShopStore();
  const isAm = language === 'am';
  const { isInstallable, isInstalled, isIOS, isAndroid, isPreviewHost, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const currentUrl = (() => {
    if (typeof window === 'undefined') return '';
    try {
      return new URL('/', window.location.origin).toString();
    } catch {
      return '';
    }
  })();

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    const markCopied = () => {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    };
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(currentUrl);
        markCopied();
        return;
      }
    } catch {
      // Fall through to legacy copy path for embedded preview iframes
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = currentUrl;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) markCopied();
      else setCopiedUrl(false);
    } catch {
      setCopiedUrl(false);
    }
  };

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS && !showAlways) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const label = isAm ? 'አፑን ጫን' : 'Install App';
  const fullLabel = isAm ? 'እንደ አፕ ጫን' : 'Install as App';

  const buttonClass =
    variant === 'sidebar'
      ? 'flex min-h-[42px] w-full items-center gap-2.5 rounded-lg border border-blue-500/30 bg-blue-600/15 px-3 py-2 text-xs font-medium text-blue-200 transition-colors hover:bg-blue-600 hover:text-white'
      : variant === 'login'
      ? 'inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:border-blue-500 hover:bg-blue-600'
      : 'inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap sm:px-3';

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClass}>
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className={variant === 'header' ? 'hidden sm:inline' : ''}>
          {variant === 'sidebar' || variant === 'login' ? fullLabel : label}
        </span>
        {variant === 'header' && <span className="sm:hidden">{isAm ? 'ጫን' : 'Install'}</span>}
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BrandLogo
                  variant="icon"
                  alt="AB Mobile"
                  className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                />
                <div>
                  <h3
                    id="pwa-install-guide-title"
                    className="font-display text-sm font-semibold text-slate-900"
                  >
                    {isAm ? 'ab mobil.com ን እንደ አፕ ይጫኑ' : 'Install ab mobil.com'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {isIOS
                      ? 'iPhone / iPad (Safari)'
                      : isAm
                      ? 'አንድሮይድ እና ኮምፒውተር'
                      : 'Android & Desktop'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={isAm ? 'ዝጋ' : 'Close'}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
                <p>
                  {isAm
                    ? 'በዚህ ቅድመ-ዕይታ ሳጥን ውስጥ ብራውዘር አፕ መጫን ስለማይፈቅድ፣ መጀመሪያ ከታች ያለውን ቁልፍ ተጭነው በቀጥታ በ Chrome ወይም Safari ይክፈቱት።'
                    : 'Browsers block app installs inside embedded previews. Open this page directly in a Chrome or Safari tab first.'}
                </p>
                {currentUrl && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{isAm ? 'በአዲስ ትር ክፈት' : 'Open in Browser'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-medium text-amber-950 transition-colors hover:bg-amber-100"
                    >
                      {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedUrl ? (isAm ? 'ተቀድቷል' : 'Copied') : isAm ? 'ሊንክ ቅዳ' : 'Copy Link'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {!isInIframe && isPreviewHost && (
              <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-[11px] leading-relaxed text-blue-950">
                {isAndroid ? (
                  isAm ? (
                    <>
                      ይህ የቅድመ-ዕይታ ሊንክ የመግቢያ ማረጋገጫ ስለሚጠይቅ Chrome ቀጥታ "Install app" ላይፈቅድ ይችላል። አሁን ለማስቀመጥ ከላይ <strong>⋮ → Add to Home screen → Create shortcut</strong> ይምረጡ። እንደ ሙሉ አፕ ለመጫን መጀመሪያ አፑን <strong>Publish</strong> አድርገው የታተመውን ሊንክ በ Chrome ይክፈቱ።
                    </>
                  ) : (
                    <>
                      This preview link requires sign-in cookies, so Chrome may block automatic "Install app". For now tap <strong>⋮ → Add to Home screen → Create shortcut</strong>, or <strong>publish</strong> the app first and open the public link in Chrome for full installation.
                    </>
                  )
                ) : isIOS ? (
                  isAm ? (
                    <>
                      እንደ ሙሉ አፕ ከሎጎ ጋር ለማስቀመጥ አፑን <strong>Publish</strong> አድርገው የታተመውን ሊንክ በ Safari መክፈት ይመከራል።
                    </>
                  ) : (
                    <>
                      For the best Home Screen install with the app icon on iPhone/iPad, <strong>publish</strong> the app and open the public link in Safari.
                    </>
                  )
                ) : isAm ? (
                  <>
                    ከዚህ በፊት "A" ፊደል የሚያሳይ የቆየ አፕ ጭነው ከነበረ፣ አንዴ ያጥፉትና እንደገና ይጫኑት — አዲሱ የ <strong>AB Mobile</strong> ሎጎ ይታያል።
                  </>
                ) : (
                  <>
                    If an older installed shortcut still shows a plain "A" icon, uninstall it once and install again to display the <strong>AB Mobile</strong> logo.
                  </>
                )}
              </div>
            )}

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-semibold text-blue-700">
                    1
                  </span>
                  <span>
                    {isAm ? (
                      <>
                        በ Safari ታችኛው ክፍል ያለውን <strong className="inline-flex items-center gap-0.5 text-slate-900"><Share className="h-3 w-3" /> Share</strong> ቁልፍ ይጫኑ።
                      </>
                    ) : (
                      <>
                        Tap the <strong className="inline-flex items-center gap-0.5 text-slate-900"><Share className="h-3 w-3" /> Share</strong> button in Safari.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-semibold text-blue-700">
                    2
                  </span>
                  <span>
                    {isAm ? (
                      <>
                        ወደ ታች ይሸብልሉ እና <strong className="text-slate-900">Add to Home Screen</strong> የሚለውን ይምረጡ።
                      </>
                    ) : (
                      <>
                        Scroll down and tap <strong className="text-slate-900">Add to Home Screen</strong>.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-semibold text-blue-700">
                    3
                  </span>
                  <span>
                    {isAm ? (
                      <>
                        ከላይ በቀኝ <strong className="text-slate-900">Add</strong> የሚለውን ይጫኑ — እንደ ዋና አፕ በስልክዎ ላይ ይቀመጣል።
                      </>
                    ) : (
                      <>
                        Tap <strong className="text-slate-900">Add</strong> in the top right to launch it like a native app.
                      </>
                    )}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-semibold text-blue-700">
                    1
                  </span>
                  <span>
                    {isAm ? (
                      <>
                        በ Chrome / Edge ራስጌ ላይ ያለውን <strong className="inline-flex items-center gap-0.5 text-slate-900"><MoreVertical className="h-3 w-3" /> ሜኑ</strong> (ወይም በአድራሻ ሳጥኑ ቀኝ ያለውን የመጫኛ ምልክት) ይጫኑ።
                      </>
                    ) : (
                      <>
                        Open the browser <strong className="inline-flex items-center gap-0.5 text-slate-900"><MoreVertical className="h-3 w-3" /> menu</strong> (or click the install icon inside the address bar).
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-semibold text-blue-700">
                    2
                  </span>
                  <span>
                    {isAm ? (
                      <>
                        <strong className="text-slate-900">Install app</strong> ወይም <strong className="text-slate-900">Add to Home screen</strong> የሚለውን ይምረጡ።
                      </>
                    ) : (
                      <>
                        Tap <strong className="text-slate-900">Install app</strong> or <strong className="text-slate-900">Add to Home screen</strong>.
                      </>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[11px] font-semibold text-blue-700">
                    3
                  </span>
                  <span>
                    {isAm
                      ? 'አፑ ያለ ብራውዘር አድራሻ ሳጥን በስልክዎ ወይም ኮምፒውተርዎ ላይ ይከፈታል።'
                      : 'Confirm to place ab mobil on your home screen in full-screen standalone mode.'}
                  </span>
                </li>
              </ol>
            )}

            {!isInIframe && currentUrl && (
              <div className="mt-4 space-y-2">
                <code className="block select-all truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-700">
                  {currentUrl}
                </code>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedUrl ? (isAm ? 'ተቀድቷል' : 'Copied') : isAm ? 'ሊንክ ቅዳ' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-3 min-h-[42px] w-full rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800"
            >
              {isAm ? 'ተረድቻለሁ' : 'Got it'}
            </button>
          </div>
        </div>,
          document.body
        )}
    </>
  );
};
