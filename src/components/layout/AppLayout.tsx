import React, { useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  Building2,
  Calendar,
  CreditCard,
  FileSpreadsheet,
  FolderTree,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tag,
  Truck,
  Users,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { getRoleLabel, translations } from '../../i18n/translations';
import type { PageId } from '../../types/shop';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { OfflineIndicator } from '../pwa/OfflineIndicator';
import { BrandLogo } from '../ui/BrandLogo';

interface NavGroup {
  labelKey: keyof typeof translations.en.navGroups;
  items: { id: PageId; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'overview',
    items: [
      { id: 'dashboard', icon: LayoutDashboard },
      { id: 'pos', icon: ShoppingCart },
    ],
  },
  {
    labelKey: 'catalog',
    items: [
      { id: 'products', icon: Package },
      { id: 'imei', icon: Smartphone },
      { id: 'inventory', icon: Boxes },
      { id: 'categories', icon: FolderTree },
      { id: 'brands', icon: Tag },
    ],
  },
  {
    labelKey: 'operations',
    items: [
      { id: 'purchases', icon: ShoppingBag },
      { id: 'suppliers', icon: Truck },
      { id: 'warranty', icon: ShieldCheck },
    ],
  },
  {
    labelKey: 'customersFinance',
    items: [
      { id: 'customers', icon: Users },
      { id: 'credit', icon: CreditCard },
      { id: 'expenses', icon: Receipt },
      { id: 'finance', icon: Wallet },
      { id: 'reports', icon: BarChart3 },
    ],
  },
  {
    labelKey: 'workspace',
    items: [
      { id: 'calendar', icon: Calendar },
      { id: 'chat', icon: MessageSquare },
    ],
  },
  {
    labelKey: 'administration',
    items: [
      { id: 'users', icon: UserCog },
      { id: 'settings', icon: Settings },
    ],
  },
];

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    language,
    setLanguage,
    currentPage,
    setCurrentPage,
    canGoBack,
    goBack,
    activeUser,
    logout,
    branches,
    activeBranchId,
    setActiveBranchId,
    resetDemoSession,
    persistenceMode,
    isLoadingData,
    inviteNotice,
    clearInviteNotice,
    cloudAuthError,
    clearCloudAuthError,
  } = useShopStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const t = translations[language];
  const isAm = language === 'am';

  const handleNavigate = (id: PageId) => {
    setCurrentPage(id);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const bottomTabs: {
    id: PageId | 'more';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: isAm ? 'ዋና ገጽ' : 'Home', icon: LayoutDashboard },
    { id: 'pos', label: isAm ? 'ሽያጭ' : 'POS', icon: ShoppingCart },
    { id: 'products', label: isAm ? 'ምርቶች' : 'Products', icon: Package },
    { id: 'finance', label: isAm ? 'ፋይናንስ' : 'Finance', icon: Wallet },
    { id: 'more', label: isAm ? 'ተጨማሪ' : 'More', icon: Menu },
  ];

  const primaryTabIds = new Set<PageId>(['dashboard', 'pos', 'products', 'finance']);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-200">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 px-5">
        <button
          type="button"
          onClick={() => handleNavigate('dashboard')}
          className="flex items-center gap-2.5 text-left focus-visible:outline-none"
        >
          <BrandLogo
            variant="icon"
            alt="AB Mobile"
            className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-slate-700/80"
          />
          <span className="font-display text-sm font-semibold tracking-tight text-white whitespace-nowrap">
            {t.appName}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label={isAm ? 'ዝርዝሩን ዝጋ' : 'Close navigation'}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Primary Sidebar">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelKey}>
            <p className="mb-1.5 px-3 text-[11px] font-medium tracking-wide text-slate-400">
              {t.navGroups[group.labelKey]}
            </p>
            <div className="space-y-0.5">
              {group.items.map(({ id, icon: Icon }) => {
                const isActive = currentPage === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavigate(id)}
                    className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{t.pages[id]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mb-2 px-3 py-1.5">
          <p className="truncate text-xs font-semibold text-white">{activeUser.name}</p>
          <p className="truncate text-[11px] text-slate-400">
            {getRoleLabel(activeUser.role, language)}
            {persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}
          </p>
        </div>
        <div className="mb-2 space-y-1.5">
          <PWAInstallButton variant="sidebar" showAlways />
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="whitespace-nowrap">{t.signOut}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh w-full overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Desktop fixed sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:gap-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            {canGoBack && (
              <button
                type="button"
                onClick={() => {
                  goBack();
                  setMobileMenuOpen(false);
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                aria-label={isAm ? 'ተመለስ' : 'Go back'}
                title={isAm ? 'ተመለስ' : 'Go back'}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label={isAm ? 'ዝርዝሩን ክፈት' : 'Open menu'}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <BrandLogo
                variant="icon"
                alt="AB Mobile"
                className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-slate-200 lg:hidden"
              />
              <span className="hidden text-slate-400 sm:inline">{t.appName}</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-900 sm:font-medium">
                {t.pages[currentPage]}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            {/* Desktop/tablet branch selector */}
            <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 md:flex">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <select
                aria-label={t.common.branch}
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="all">{t.allBranches}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* In-app PWA install trigger when browser supports native prompt or guided steps */}
            <PWAInstallButton variant="header" showAlways />

            {/* Language toggle */}
            <div
              className="flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
              role="group"
              aria-label={t.languageLabel}
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`flex min-h-[34px] items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-2.5 ${
                  language === 'en'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Globe className="hidden h-3 w-3 sm:inline" />
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('am')}
                className={`flex min-h-[34px] items-center rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap sm:px-2.5 ${
                  language === 'am'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                አማ
              </button>
            </div>
          </div>
        </header>

        {/* Top mobile navigation bar (moved from bottom) */}
        <nav
          aria-label={isAm ? 'የላይኛው አሰሳ' : 'Mobile top navigation'}
          className="sticky top-14 z-20 border-b border-slate-200 bg-white/98 backdrop-blur-xs lg:hidden"
        >
          <div className="grid grid-cols-5">
            {bottomTabs.map(({ id, label, icon: Icon }) => {
              const isActive =
                id === 'more'
                  ? mobileMenuOpen || !primaryTabIds.has(currentPage)
                  : currentPage === id && !mobileMenuOpen;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => (id === 'more' ? setMobileMenuOpen(true) : handleNavigate(id))}
                  className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 border-b-2 px-1 py-1.5 text-[10px] font-medium transition-colors ${
                    isActive
                      ? 'border-blue-600 bg-blue-50/40 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isActive ? 'text-blue-600' : 'text-slate-500'}`} />
                  <span className="max-w-full truncate leading-tight">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <OfflineIndicator />

        {/* Compact mobile branch selector */}
        {branches.length > 0 && (
          <div className="flex items-center gap-2 border-b border-slate-200 bg-white/95 px-3 py-2 md:hidden">
            <Building2 className="h-4 w-4 shrink-0 text-slate-500" />
            <label htmlFor="mobile-branch-select" className="sr-only">
              {t.common.branch}
            </label>
            <select
              id="mobile-branch-select"
              value={activeBranchId}
              onChange={(e) => setActiveBranchId(e.target.value)}
              className="min-h-[36px] flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">{t.allBranches}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Demo notice shown ONLY in temporary local demo mode */}
        {persistenceMode === 'demo' && (
          <div className="border-b border-blue-200/80 bg-blue-50/70 px-3 py-2 sm:px-6">
            <div className="mx-auto flex max-w-7xl flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2 text-xs text-slate-700 sm:items-center">
                <FileSpreadsheet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700 sm:mt-0" />
                <span>
                  <strong className="font-semibold text-slate-900">{t.demoBannerTitle}:</strong>{' '}
                  {t.demoBannerBody}
                </span>
              </div>
              <button
                type="button"
                onClick={resetDemoSession}
                className="inline-flex shrink-0 items-center gap-1.5 self-start text-xs font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap sm:self-auto"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.resetDemoData}
              </button>
            </div>
          </div>
        )}

        {/* Viewport content */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-4 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-6 lg:pb-8">
          {inviteNotice && (
            <div
              className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                inviteNotice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <span>
                {inviteNotice.type === 'success'
                  ? `${t.invite.joinedSuccess} ${inviteNotice.detail ?? ''}`
                  : inviteNotice.code === 'email_mismatch'
                  ? `${t.invite.emailMismatch} ${inviteNotice.detail ?? ''}`
                  : t.invite.inviteInvalid}
              </span>
              <button
                type="button"
                onClick={clearInviteNotice}
                aria-label={isAm ? 'ማሳወቂያውን ዝጋ' : 'Dismiss notification'}
                className="rounded-lg p-1 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {cloudAuthError && (
            <div className="mb-4 flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between">
              <span>
                {cloudAuthError.code === 'unverified_email'
                  ? isAm
                    ? 'የመረጡት የ Google መለያ የተረጋገጠ ኢሜይል የለውም። እባክዎ ወጥተው በተረጋገጠ Gmail መለያዎ እንደገና ይግቡ።'
                    : 'Your Google account does not have a verified email. Please sign out and sign in with a verified Gmail account.'
                  : cloudAuthError.code === 'permission_denied'
                  ? isAm
                    ? 'የዳታቤዝ መረጃዎን ለመጫን ፈቃድ አልተገኘም። እባክዎ ወጥተው በተረጋገጠው የ Google መለያዎ እንደገና ይግቡ።'
                    : 'Could not access your cloud shop workspace due to permissions. Please sign out and sign in again with your verified Google account.'
                  : isAm
                  ? 'የዳታቤዝ መረጃን መጫን አልተቻለም። እባክዎ ኢንተርኔት ግንኙነትዎን ያረጋግጡ ወይም እንደገና ይግቡ።'
                  : 'Could not load your cloud workspace. Please check your connection or sign in again.'}
              </span>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1.5 font-medium text-red-900 hover:bg-red-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {isAm ? 'መለያ ቀይር' : 'Switch account'}
                </button>
                <button
                  type="button"
                  onClick={clearCloudAuthError}
                  aria-label={isAm ? 'ማሳወቂያውን ዝጋ' : 'Dismiss notification'}
                  className="rounded-lg p-1 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {isLoadingData ? (
            <div className="space-y-4">
              <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
                <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
                <div className="col-span-2 h-24 animate-pulse rounded-xl border border-slate-200 bg-white sm:col-span-1" />
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
};
