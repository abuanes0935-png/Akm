import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Plus, ShieldCheck } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { BRAND_BADGE_SRC, BRAND_LOGO_SRC, BrandLogo } from '../components/ui/BrandLogo';

export const SettingsPage: React.FC = () => {
  const {
    language,
    setLanguage,
    settings,
    updateSettings,
    branches,
    addBranch,
    persistenceMode,
    categories,
    brands,
    products,
    imeiUnits,
    suppliers,
    purchases,
    customers,
    sales,
    creditPayments,
    warranties,
    expenses,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const defaultCity = isAm ? 'አዲስ አበባ' : 'Addis Ababa';

  // Local draft avoids firing a Firestore write on every keystroke.
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);
  const [backupToast, setBackupToast] = useState(false);

  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [branchSaving, setBranchSaving] = useState(false);
  const [branchError, setBranchError] = useState<string | null>(null);
  const [branchForm, setBranchForm] = useState({
    name: '',
    code: '',
    city: defaultCity,
    address: '',
  });

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const hasChanges =
    draft.shopName !== settings.shopName ||
    draft.tinNumber !== settings.tinNumber ||
    draft.phone !== settings.phone ||
    draft.defaultTaxRate !== settings.defaultTaxRate ||
    draft.allowNegativeAccessoryStock !== settings.allowNegativeAccessoryStock;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setSavedToast(false);
    setSaving(true);
    try {
      await updateSettings({
        shopName: draft.shopName.trim() || 'ab mobil.com',
        tinNumber: draft.tinNumber.trim(),
        phone: draft.phone.trim(),
        defaultTaxRate: Math.min(50, Math.max(0, Number(draft.defaultTaxRate) || 0)),
        enforceUniqueImei: true,
        allowNegativeAccessoryStock: Boolean(draft.allowNegativeAccessoryStock),
      });
      setSavedToast(true);
      window.setTimeout(() => setSavedToast(false), 3000);
    } catch {
      setSaveError(
        isAm
          ? 'ቅንብሮችን ማስቀመጥ አልተቻለም። የሱቁ ባለቤት መሆንዎን ያረጋግጡና ይሞክሩ።'
          : 'Could not save settings. Only the shop owner can modify workspace settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchForm.name.trim() || !branchForm.code.trim()) return;
    setBranchError(null);
    setBranchSaving(true);
    try {
      await addBranch({
        name: branchForm.name.trim(),
        code: branchForm.code.trim().toUpperCase(),
        city: branchForm.city.trim() || defaultCity,
        address: branchForm.address.trim() || '-',
        isPrimary: branches.length === 0,
      });
      setBranchForm({ name: '', code: '', city: defaultCity, address: '' });
      setBranchModalOpen(false);
    } catch {
      setBranchError(
        isAm
          ? 'ቅርንጫፍ መጨመር አልተቻለም። የሱቁ ባለቤት መለያ ብቻ አዲስ ቅርንጫፍ መፍጠር ይችላል።'
          : 'Could not add branch. Only the shop owner can create branches.'
      );
    } finally {
      setBranchSaving(false);
    }
  };

  const handleDownloadLogo = async (url: string, filename: string, fallbackDataUrl: string) => {
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.startsWith('image/')) {
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
        return;
      }
    } catch {
      // Fall back to inlined image below
    }
    const link = document.createElement('a');
    link.href = fallbackDataUrl;
    link.download = filename.replace(/\.png$/i, '.jpg');
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'ab mobil.com',
      version: 1,
      settings,
      branches,
      categories,
      brands,
      products,
      imeiUnits,
      suppliers,
      purchases,
      customers,
      sales,
      creditPayments,
      warranties,
      expenses,
    };
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const dateTag = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `ab-mobil-backup-${dateTag}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    setBackupToast(true);
    window.setTimeout(() => setBackupToast(false), 3500);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={persistenceMode === 'demo' ? t.demoRecordBadge : settings.shopName}
        title={t.pages.settings}
        subtitle={
          isAm
            ? 'የሱቁን መረጃ፣ የክምችት ደንቦችን እና የቅርንጫፍ አድራሻዎችን ያስተካክሉ።'
            : 'Configure shop profile, inventory rules, and branch locations.'
        }
      />

      {savedToast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          <span>{isAm ? 'ቅንብሮች ተቀምጠዋል።' : 'Settings saved.'}</span>
        </div>
      )}

      {saveError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{saveError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSave(e)}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {isAm ? 'የንግድ እና ክምችት ደንቦች' : 'Business & Inventory Rules'}
            </h2>
            {hasChanges && (
              <span className="text-[11px] font-medium text-amber-700">
                {isAm ? 'ያልተቀመጡ ለውጦች' : 'Unsaved changes'}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የሱቅ ስም' : 'Shop Name'}
              </label>
              <input
                required
                type="text"
                maxLength={120}
                value={draft.shopName}
                onChange={(e) => setDraft({ ...draft, shopName: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የግብር መለያ ቁጥር (TIN)' : 'TIN Number'}
              </label>
              <input
                type="text"
                maxLength={40}
                value={draft.tinNumber}
                onChange={(e) => setDraft({ ...draft, tinNumber: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የመገኛ ስልክ' : 'Contact Phone'}
              </label>
              <input
                type="tel"
                maxLength={40}
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.languageLabel}
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'am')}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              >
                <option value="en">English (EN)</option>
                <option value="am">{isAm ? 'አማርኛ' : 'አማርኛ (Amharic)'}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'ተጨማሪ እሴት ታክስ (VAT %)' : 'VAT / Tax Rate (%)'}
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={draft.defaultTaxRate}
                onChange={(e) =>
                  setDraft({ ...draft, defaultTaxRate: Number(e.target.value) || 0 })
                }
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-base focus:border-blue-600 focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <label className="flex min-h-[36px] cursor-not-allowed items-start gap-3 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={true}
                disabled={true}
                readOnly
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600 opacity-80"
              />
              <span>
                {isAm
                  ? 'በሁሉም ቅርንጫፎች የተደገመ IMEI 1 / IMEI 2 እንዳይመዘገብ ከልክል (ሁልጊዜ ንቁ)'
                  : 'Prevent duplicate IMEI 1 / IMEI 2 registration across all branches (Always Active)'}
                <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                  {isAm
                    ? 'ይህ ጥበቃ በዳታ ቤዝ ደረጃም በቋሚነት ተቆልፏል፤ ተመሳሳይ IMEI በፍጹም አይመዘገብም።'
                    : 'Permanently enforced at both form and database levels to guarantee unique IMEI records.'}
                </span>
              </span>
            </label>
            <label className="flex min-h-[36px] cursor-pointer items-center gap-3 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={draft.allowNegativeAccessoryStock}
                onChange={(e) =>
                  setDraft({ ...draft, allowNegativeAccessoryStock: e.target.checked })
                }
                className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-600"
              />
              {isAm
                ? 'የተጨማሪ ዕቃዎች ብዛት ዜሮ ሲደርስ ሽያጭ ፍቀድ'
                : 'Allow accessory checkout when quantity reaches zero'}
            </label>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            {hasChanges && (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDraft(settings);
                  setSaveError(null);
                }}
                className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {t.common.cancel}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-lg bg-blue-600 px-5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? (isAm ? 'በማስቀመጥ ላይ...' : 'Saving...') : t.common.save}
            </button>
          </div>
        </form>

        {/* Multi-branch management */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 lg:self-start">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAm ? 'የሱቅ ቅርንጫፎች' : 'Shop Branches'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isAm
                  ? 'ክምችት፣ IMEI፣ ሽያጭ እና ሰራተኞች በቅርንጫፍ ተደራጅተዋል።'
                  : 'Stock, IMEIs, sales, and staff are organized by branch.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBranchError(null);
                setBranchForm({ name: '', code: '', city: defaultCity, address: '' });
                setBranchModalOpen(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {isAm ? 'ቅርንጫፍ ጨምር' : 'Add Branch'}
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {branches.map((b) => (
              <div key={b.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">{b.name}</p>
                  <span className="font-mono text-xs text-slate-500">{b.code}</span>
                </div>
                <p className="text-xs text-slate-500">
                  {b.address} · {b.city}
                </p>
              </div>
            ))}
            {branches.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-500">
                {isAm
                  ? 'እስካሁን ምንም ቅርንጫፍ አልተጨመረም። ከላይ የመጀመሪያውን ቅርንጫፍ ይጨምሩ።'
                  : 'No branches configured yet. Add your first branch above.'}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Data protection & backup */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAm ? 'የመረጃ ጥበቃ እና ምትኬ (Backup)' : 'Data Protection & Backup'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {isAm
                  ? 'መረጃዎ በክላውድ እና በስልክዎ/ኮምፒውተርዎ ከመስመር ውጭ ማህደረ ትውስታ ይቀመጣል። የተሸጡ ስልኮች (IMEI)፣ ያልተከፈለ ዕዳ ያለባቸው ደንበኞች እና አቅራቢዎች እንዳይሰረዙ ተቆልፈዋል።'
                  : 'Shop data is synced to the cloud and cached offline on this device. Sold IMEIs and records with unpaid balances are protected against accidental deletion.'}
              </p>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-slate-500">
                <span>{isAm ? `ምርቶች፡ ${products.length}` : `Products: ${products.length}`}</span>
                <span>{isAm ? `IMEI፡ ${imeiUnits.length}` : `IMEIs: ${imeiUnits.length}`}</span>
                <span>{isAm ? `ሽያጮች፡ ${sales.length}` : `Sales: ${sales.length}`}</span>
                <span>{isAm ? `ደንበኞች፡ ${customers.length}` : `Customers: ${customers.length}`}</span>
              </div>
              {backupToast && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isAm ? 'የመረጃ ምትኬ ፋይል ወርዷል።' : 'Backup file downloaded.'}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>{isAm ? 'ሙሉ ምትኬ አውርድ (JSON)' : 'Download Full Backup (JSON)'}</span>
          </button>
        </div>
      </section>

      {/* Brand logo preview & download */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'የኤቢ ሞባይል ሎጎ' : 'AB Mobile Brand Logos'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {isAm
              ? 'ለቴሌግራም፣ ፌስቡክ፣ ደረሰኝ ወይም የሱቅ ምልክት ሁለቱንም ከፍተኛ ጥራት ያላቸው PNG ሎጎዎች በቀጥታ ያውርዱ።'
              : 'Download high-resolution PNG logos for social media profiles, receipts, and shop signage.'}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex h-48 items-center justify-center bg-[#0A162E] p-4 sm:h-52">
              <BrandLogo
                variant="icon"
                alt={isAm ? 'የኤቢ ሞባይል ጥቁር ሰማያዊ አፕ ሎጎ' : 'AB Mobile dark app icon logo'}
                className="h-full w-auto max-w-full rounded-xl object-contain"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-3 bg-white p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isAm ? 'የአፕና ፕሮፋይል ሎጎ (ጥቁር)' : 'App Icon & Profile Logo (Dark)'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isAm
                    ? 'ለስልክ አፕ፣ ቴሌግራም፣ ዋትስአፕ እና የማህበራዊ ሚዲያ ፕሮፋይል።'
                    : 'Best for app icons, Telegram, WhatsApp, and social avatars.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDownloadLogo('./ab-mobile-logo.png', 'ab-mobile-logo.png', BRAND_LOGO_SRC)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>{isAm ? 'PNG አውርድ (1024×1024)' : 'Download PNG (1024×1024)'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <div className="flex h-48 items-center justify-center border-b border-slate-100 bg-white p-4 sm:h-52">
              <BrandLogo
                variant="badge"
                alt={isAm ? 'የኤቢ ሞባይል ነጭ ዳራ የህትመት ሎጎ' : 'AB Mobile light print and receipt logo'}
                className="h-full w-auto max-w-full object-contain"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between gap-3 bg-white p-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {isAm ? 'ለህትመትና ደረሰኝ ሎጎ (ነጭ)' : 'Print & Receipt Logo (Light)'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isAm
                    ? 'ለደረሰኝ፣ ቢዝነስ ካርድ፣ ባነር እና ቀላል ዳራ ላላቸው ፖስቶች።'
                    : 'Ideal for receipts, business cards, banners, and light backgrounds.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleDownloadLogo('./ab-mobile-badge.png', 'ab-mobile-badge.png', BRAND_BADGE_SRC)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>{isAm ? 'PNG አውርድ (1024×1024)' : 'Download PNG (1024×1024)'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <Modal
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title={isAm ? 'የሱቅ ቅርንጫፍ ጨምር' : 'Add Shop Branch'}
      >
        <form onSubmit={(e) => void handleAddBranch(e)} className="space-y-4">
          {branchError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {branchError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የቅርንጫፍ ስም' : 'Branch Name'}
            </label>
            <input
              required
              type="text"
              value={branchForm.name}
              onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
              placeholder={isAm ? 'ለምሳሌ፡ ፒያሳ ቅርንጫፍ' : 'e.g. Piassa Branch'}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የቅርንጫፍ ኮድ' : 'Branch Code'}
              </label>
              <input
                required
                type="text"
                value={branchForm.code}
                onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                placeholder="ADD-PIA-03"
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 font-mono text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'ከተማ' : 'City'}
              </label>
              <input
                required
                type="text"
                value={branchForm.city}
                onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'አድራሻ' : 'Street Address'}
            </label>
            <input
              required
              type="text"
              value={branchForm.address}
              onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
              className="min-h-[44px] w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm"
            />
          </div>
          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={branchSaving}
              onClick={() => setBranchModalOpen(false)}
              className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={branchSaving}
              className="min-h-[44px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {branchSaving ? (isAm ? 'በማስቀመጥ ላይ...' : 'Saving...') : t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
