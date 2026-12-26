import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Globe, Link2 } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { useShopStore } from '../context/ShopStoreContext';
import { getRoleLabel, translations } from '../i18n/translations';
import { PWAInstallButton } from '../components/pwa/PWAInstallButton';
import { OfflineIndicator } from '../components/pwa/OfflineIndicator';
import { BrandLogo } from '../components/ui/BrandLogo';

export const LoginPage: React.FC = () => {
  const {
    language,
    setLanguage,
    users,
    branches,
    loginWithGoogleAccount,
    loginAsDemoUser,
    pendingInviteCode,
    cloudAuthError,
    clearCloudAuthError,
  } = useShopStore();
  const t = translations[language];
  const lt = t.login;

  const [selectedUserId, setSelectedUserId] = useState(users[0]?.id ?? 'user-1');
  const [selectedBranchId, setSelectedBranchId] = useState('all');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);

  const selectedUser = users.find((u) => u.id === selectedUserId) ?? users[0];

  const isUnauthorizedDomain = authError?.includes('unauthorized-domain');
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  const handleCopyHost = async () => {
    const cleanHost = currentHost.trim();
    if (!cleanHost) return;
    const markCopied = () => {
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    };
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(cleanHost);
        markCopied();
        return;
      }
    } catch {
      // Fall through to legacy copy path
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = cleanHost;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (ok) markCopied();
      else setCopiedHost(false);
    } catch {
      setCopiedHost(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const res = await loginWithGoogleAccount();
      if (!res.ok) {
        setAuthError(
          res.error ??
            (language === 'am'
              ? 'በ Google መግባት አልተቻለም።'
              : 'Could not complete Google Sign-In.')
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginAsDemoUser(selectedUser.id, selectedBranchId);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0F172A]">
      <OfflineIndicator />
      <div className="flex flex-1 flex-col lg:flex-row">
      {/* Left Brand / Navy Panel */}
      <div className="flex flex-col justify-between p-5 text-white sm:p-8 lg:w-5/12 lg:p-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo
              variant="icon"
              alt="AB Mobile"
              className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-slate-700/80"
            />
            <span className="font-display text-lg font-semibold tracking-tight">{t.appName}</span>
          </div>

          <div className="flex items-center rounded-lg border border-slate-700 bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`flex min-h-[32px] items-center gap-1 rounded-md px-2.5 text-xs font-medium ${
                language === 'en' ? 'bg-blue-600 text-white' : 'text-slate-300'
              }`}
            >
              <Globe className="h-3 w-3" />
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('am')}
              className={`min-h-[32px] rounded-md px-2.5 text-xs font-medium ${
                language === 'am' ? 'bg-blue-600 text-white' : 'text-slate-300'
              }`}
            >
              አማ
            </button>
          </div>
        </div>

        <div className="my-5 max-w-md sm:my-8 lg:my-10">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white text-balance sm:text-3xl">
            {lt.heading}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:mt-3 sm:text-sm">{lt.subheading}</p>

          <dl className="mt-6 hidden space-y-3 border-t border-slate-800 pt-6 text-xs text-slate-300 sm:block lg:mt-8">
            <div className="flex justify-between">
              <dt className="text-slate-400">
                {language === 'am' ? 'የ IMEI ስርዓት' : 'IMEI Architecture'}
              </dt>
              <dd className="font-medium text-white">
                {language === 'am' ? 'ባለሁለት ሲም + ድግግሞሽ መከላከያ' : 'Dual-SIM + Duplicate Guard'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">
                {language === 'am' ? 'ገንዘብ እና ቋንቋ' : 'Currency & Locale'}
              </dt>
              <dd className="font-medium text-white">
                {language === 'am' ? 'ብር (ETB) · አማርኛ እና English' : 'ETB · English & Amharic'}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-400">
                {language === 'am' ? 'ብዙ ቅርንጫፎች' : 'Multi-Branch'}
              </dt>
              <dd className="font-medium text-white">
                {language === 'am' ? 'በቅርንጫፍ የተከፋፈለ ክምችት እና POS' : 'Branch-scoped Stock & POS'}
              </dd>
            </div>
          </dl>
          <div className="mt-5 max-w-xs sm:mt-6">
            <PWAInstallButton variant="login" showAlways />
          </div>
        </div>

        <p className="hidden text-xs text-slate-400 sm:block">{lt.phase1Notice}</p>
      </div>

      {/* Right White Sign-in Card */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-4 pb-20 sm:p-10">
        <div className="w-full max-w-md space-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:space-y-6 sm:p-8">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">{t.pages.login}</h2>
            <p className="mt-1 text-xs text-slate-500">
              {language === 'am'
                ? 'የተቀመጡ የሱቅ መዝገቦችዎን ለማግኘት በ Google መለያዎ ይግቡ።'
                : 'Sign in with your Google account to access your saved shop records.'}
            </p>
          </div>

          {pendingInviteCode && (
            <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <span>{t.invite.loginBanner}</span>
            </div>
          )}

          {cloudAuthError && !authError && (
            <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <p className="font-semibold">
                {cloudAuthError.code === 'unverified_email'
                  ? language === 'am'
                    ? 'የተረጋገጠ ኢሜይል ያለው የ Google መለያ ያስፈልጋል'
                    : 'A Google account with a verified email is required'
                  : language === 'am'
                  ? 'የዳታቤዝ ፈቃድ ስህተት ተፈጥሯል'
                  : 'Database access permission error'}
              </p>
              <p className="leading-relaxed text-amber-900">
                {cloudAuthError.code === 'unverified_email'
                  ? language === 'am'
                    ? 'የመረጡት መለያ ኢሜይሉን ወይም ማረጋገጫውን አላጋራም። እባክዎ ከታች "Sign in with Google" በመጫን የተረጋገጠ Gmail መለያዎን (ለምሳሌ safarimobigo5@gmail.com) ይምረጡ።'
                    : 'The selected Google session did not include a verified email address. Please tap "Sign in with Google" and choose your verified Gmail account (e.g. safarimobigo5@gmail.com).'
                  : language === 'am'
                  ? 'እባክዎ ወጥተው በተፈቀደው የ Google መለያዎ እንደገና ይግቡ።'
                  : 'Please sign out and sign back in with your authorized Google account.'}
              </p>
              <button
                type="button"
                onClick={clearCloudAuthError}
                className="text-[11px] font-medium text-amber-900 underline hover:text-amber-950"
              >
                {language === 'am' ? 'ዝጋ' : 'Dismiss'}
              </button>
            </div>
          )}

          {authError && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <p className="font-medium">{authError}</p>
              {isUnauthorizedDomain && currentHost && (
                <div className="space-y-2 border-t border-red-200/80 pt-2 text-[11px] text-red-900">
                  <p>
                    {language === 'am'
                      ? 'ይህን ዶሜይን Firebase Console → Authentication → Settings → Authorized domains ውስጥ ያክሉ፦'
                      : 'Add this domain under Firebase Console → Authentication → Settings → Authorized domains:'}
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 select-all break-all rounded border border-red-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900">
                      {currentHost}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyHost}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1.5 font-medium text-red-900 hover:bg-red-100"
                    >
                      {copiedHost ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedHost ? (language === 'am' ? 'ተቀድቷል' : 'Copied') : language === 'am' ? 'ቅዳ' : 'Copy'}
                    </button>
                  </div>
                  <a
                    href={firebaseAuthSettingsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-blue-700 underline hover:text-blue-800"
                  >
                    {language === 'am' ? 'Firebase Authorized domains ክፈት' : 'Open Firebase Authorized domains'}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleLogin}
            className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            {signingIn
              ? language === 'am'
                ? 'በመግባት ላይ...'
                : 'Signing in...'
              : lt.googleSignInButton}
          </button>

          <form onSubmit={handleDemoSubmit} className="space-y-4 border-t border-slate-200 pt-5">
            <p className="text-xs font-medium text-slate-600">{lt.demoRoleHint}</p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {users.slice(0, 4).map((u) => {
                const active = u.id === selectedUser?.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <p className="truncate text-xs font-semibold">{u.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {getRoleLabel(u.role, language)}
                    </p>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {lt.branchLabel}
              </label>
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="all">{t.allBranches}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50"
            >
              {lt.previewDemoButton}
            </button>
          </form>
        </div>
      </div>
      </div>
    </div>
  );
};
