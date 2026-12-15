import React, { useState } from 'react';
import { CheckCircle2, Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const SettingsPage: React.FC = () => {
  const {
    language,
    setLanguage,
    settings,
    updateSettings,
    branches,
    addBranch,
    persistenceMode,
  } = useShopStore();
  const t = translations[language];
  const [savedToast, setSavedToast] = useState(false);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [branchForm, setBranchForm] = useState({
    name: '',
    code: '',
    city: 'Addis Ababa',
    address: '',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings(settings);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 3000);
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchForm.name.trim() || !branchForm.code.trim()) return;
    await addBranch({
      name: branchForm.name.trim(),
      code: branchForm.code.trim().toUpperCase(),
      city: branchForm.city.trim() || 'Addis Ababa',
      address: branchForm.address.trim() || '-',
      isPrimary: branches.length === 0,
    });
    setBranchForm({ name: '', code: '', city: 'Addis Ababa', address: '' });
    setBranchModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={persistenceMode === 'demo' ? t.demoRecordBadge : settings.shopName}
        title={t.pages.settings}
        subtitle="Configure shop profile, inventory rules, and branch locations."
      />

      {savedToast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          <span>Settings saved.</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleSave(e)}
          className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <h2 className="font-display text-base font-semibold text-slate-900">
            Business & Inventory Rules
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Shop Name</label>
              <input
                type="text"
                value={settings.shopName}
                onChange={(e) => void updateSettings({ shopName: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">TIN Number</label>
              <input
                type="text"
                value={settings.tinNumber}
                onChange={(e) => void updateSettings({ tinNumber: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Contact Phone</label>
              <input
                type="text"
                value={settings.phone}
                onChange={(e) => void updateSettings({ phone: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {t.languageLabel}
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'am')}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="en">English (EN)</option>
                <option value="am">አማርኛ (Amharic)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                VAT / Tax Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={settings.defaultTaxRate}
                onChange={(e) =>
                  void updateSettings({ defaultTaxRate: Number(e.target.value) || 0 })
                }
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={settings.enforceUniqueImei}
                onChange={(e) => void updateSettings({ enforceUniqueImei: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Prevent duplicate IMEI 1 / IMEI 2 registration across all branches
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800">
              <input
                type="checkbox"
                checked={settings.allowNegativeAccessoryStock}
                onChange={(e) =>
                  void updateSettings({ allowNegativeAccessoryStock: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Allow accessory checkout when quantity reaches zero
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-blue-600 px-5 text-xs font-medium text-white hover:bg-blue-700"
            >
              {t.common.save}
            </button>
          </div>
        </form>

        {/* Multi-branch management */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 lg:self-start">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Shop Branches
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Stock, IMEIs, sales, and staff are organized by branch.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBranchModalOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Branch
            </button>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {branches.map((b) => (
              <div key={b.id} className="py-3">
                <div className="flex items-center justify-between">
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
                No branches configured yet. Add your first branch above.
              </p>
            )}
          </div>
        </div>
      </div>

      <Modal open={branchModalOpen} onClose={() => setBranchModalOpen(false)} title="Add Shop Branch">
        <form onSubmit={(e) => void handleAddBranch(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Branch Name</label>
            <input
              required
              type="text"
              value={branchForm.name}
              onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })}
              placeholder="e.g. Piassa Branch"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Branch Code</label>
              <input
                required
                type="text"
                value={branchForm.code}
                onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })}
                placeholder="ADD-PIA-03"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">City</label>
              <input
                required
                type="text"
                value={branchForm.city}
                onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Street Address</label>
            <input
              required
              type="text"
              value={branchForm.address}
              onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setBranchModalOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
