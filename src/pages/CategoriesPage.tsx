import React, { useState } from 'react';
import { AlertCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { Category, TrackingType } from '../types/shop';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

const STANDARD_CATEGORY_PRESETS: {
  nameEn: string;
  nameAm: string;
  trackingType: TrackingType;
  description: string;
  matchTerms: string[];
}[] = [
  {
    nameEn: 'Smartphones',
    nameAm: 'ስማርትፎኖች',
    trackingType: 'imei',
    description: 'IMEI-tracked smartphones (Single & Dual-SIM)',
    matchTerms: ['smartphone', 'phone', 'ስማርትፎን'],
  },
  {
    nameEn: 'Chargers & Cables',
    nameAm: 'ቻርጀር እና ገመድ',
    trackingType: 'quantity',
    description: 'Fast adapters and USB charging cables',
    matchTerms: ['charger', 'ቻርጀር'],
  },
  {
    nameEn: 'Powerbanks',
    nameAm: 'ፓወርባንክ',
    trackingType: 'quantity',
    description: 'Portable battery powerbanks',
    matchTerms: ['powerbank', 'power bank', 'ፓወርባንክ'],
  },
  {
    nameEn: 'Screens & Glass',
    nameAm: 'ስክሪን እና መከላከያ',
    trackingType: 'quantity',
    description: 'Replacement screens and tempered glass protectors',
    matchTerms: ['screen', 'glass', 'ስክሪን'],
  },
  {
    nameEn: 'Flash Drives & Memory',
    nameAm: 'ፍላሽ እና ሚሞሪ',
    trackingType: 'quantity',
    description: 'USB/OTG flash drives and microSD cards',
    matchTerms: ['flash', 'memory', 'ፍላሽ'],
  },
  {
    nameEn: 'Phone Batteries',
    nameAm: 'የስልክ ባትሪ',
    trackingType: 'quantity',
    description: 'Replacement smartphone batteries',
    matchTerms: ['battery', 'batteries', 'ባትሪ'],
  },
  {
    nameEn: 'Electronics',
    nameAm: 'ኤሌክትሮኒክስ',
    trackingType: 'quantity',
    description: 'General electronics, gadgets, and accessories',
    matchTerms: ['electronic', 'electronics', 'ኤሌክትሮኒክስ'],
  },
];

export const CategoriesPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    categories,
    products,
    addCategory,
    updateCategory,
    deleteCategory,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [addingPresetKey, setAddingPresetKey] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameAm, setNameAm] = useState('');
  const [trackingType, setTrackingType] = useState<TrackingType>('quantity');
  const [description, setDescription] = useState('');

  const missingPresets = STANDARD_CATEGORY_PRESETS.filter(
    (preset) =>
      !categories.some((cat) => {
        const hay = `${cat.nameEn} ${cat.nameAm}`.toLowerCase();
        return preset.matchTerms.some((term) => hay.includes(term));
      })
  );

  const handleAddPreset = async (preset: (typeof STANDARD_CATEGORY_PRESETS)[number]) => {
    setAddingPresetKey(preset.nameEn);
    setPageError(null);
    try {
      await addCategory({
        nameEn: preset.nameEn,
        nameAm: preset.nameAm,
        trackingType: preset.trackingType,
        description: preset.description,
      });
    } catch (err) {
      setPageError(formatReadableError(err, language));
    } finally {
      setAddingPresetKey(null);
    }
  };

  const openCreateModal = () => {
    setEditingCategory(null);
    setNameEn('');
    setNameAm('');
    setTrackingType('quantity');
    setDescription('');
    setModalOpen(true);
  };

  const openEditModal = (cat: Category) => {
    setEditingCategory(cat);
    setNameEn(cat.nameEn);
    setNameAm(cat.nameAm);
    setTrackingType(cat.trackingType);
    setDescription(cat.description);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim()) return;
    setPageError(null);
    const payload = {
      nameEn: nameEn.trim(),
      nameAm: nameAm.trim() || nameEn.trim(),
      trackingType,
      description: description.trim(),
    };
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, payload);
      } else {
        await addCategory(payload);
      }
      setEditingCategory(null);
      setNameEn('');
      setNameAm('');
      setDescription('');
      setModalOpen(false);
    } catch (err) {
      setPageError(formatReadableError(err, language));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCategory) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteCategory(deletingCategory.id);
      setDeletingCategory(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
      setDeletingCategory(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${categories.length} ${t.common.totalCount} · ${t.demoRecordBadge}`
            : `${categories.length} ${t.common.totalCount}`
        }
        title={t.pages.categories}
        subtitle={
          isAm
            ? 'በ IMEI የሚቆጠሩ የስልክ ምድቦችን እና በብዛት የሚቆጠሩ የተጨማሪ ዕቃ ምድቦችን ያስተዳድሩ።'
            : 'Configure IMEI-tracked device categories vs quantity-tracked accessory categories.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {t.common.add} {t.pages.categories}
          </button>
        }
      />

      {pageError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{pageError}</span>
        </div>
      )}

      {missingPresets.length > 0 && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
          <p className="text-xs font-semibold text-slate-900">
            {language === 'am'
              ? 'ፈጣን የምድብ መጨመሪያ (በአንድ ጠቅታ ይጨምሩ):'
              : 'Quick-add missing shop categories:'}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {missingPresets.map((preset) => (
              <button
                key={preset.nameEn}
                type="button"
                disabled={addingPresetKey === preset.nameEn}
                onClick={() => void handleAddPreset(preset)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{language === 'am' ? preset.nameAm : preset.nameEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {categories.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ገና የተመዘገበ ምድብ የለም።' : 'No categories configured yet.'}
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {categories.map((cat) => {
              const count = products.filter((p) => p.categoryId === cat.id).length;
              return (
                <div key={cat.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">
                        {isAm ? cat.nameAm : cat.nameEn}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {isAm ? cat.nameEn : cat.nameAm}
                      </p>
                    </div>
                    <div className="inline-flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(cat)}
                        aria-label={`${t.common.edit} ${cat.nameEn}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingCategory(cat)}
                        aria-label={`${t.common.delete} ${cat.nameEn}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {cat.description && <p className="text-xs text-slate-600">{cat.description}</p>}
                  <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                    <span className="text-slate-600">
                      {cat.trackingType === 'imei'
                        ? t.products.imeiTracked
                        : t.products.quantityTracked}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {count} {t.pages.products}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'ምድብ (EN / አማ)' : 'Category (EN / አማ)'}</th>
                    <th className="px-5 py-3">{t.products.trackingMode}</th>
                    <th className="px-5 py-3">{isAm ? 'መግለጫ' : 'Description'}</th>
                    <th className="px-5 py-3 text-right">{t.pages.products}</th>
                    <th className="px-5 py-3 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((cat) => {
                    const count = products.filter((p) => p.categoryId === cat.id).length;
                    return (
                      <tr key={cat.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-medium text-slate-900">{isAm ? cat.nameAm : cat.nameEn}</p>
                          <p className="text-xs text-slate-500">{isAm ? cat.nameEn : cat.nameAm}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                          {cat.trackingType === 'imei'
                            ? t.products.imeiTracked
                            : t.products.quantityTracked}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{cat.description}</td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {count}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(cat)}
                              aria-label={`${t.common.edit} ${cat.nameEn}`}
                              title={t.common.edit}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCategory(cat)}
                              aria-label={`${t.common.delete} ${cat.nameEn}`}
                              title={t.common.delete}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCategory(null);
        }}
        title={`${editingCategory ? t.common.edit : t.common.add} ${t.pages.categories}`}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'ስም (በእንግሊዝኛ)' : 'Name (English)'}
            </label>
            <input
              required
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'ስም (በአማርኛ)' : 'Name (Amharic)'}
            </label>
            <input
              type="text"
              value={nameAm}
              onChange={(e) => setNameAm(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t.products.trackingMode}</label>
            <select
              value={trackingType}
              onChange={(e) => setTrackingType(e.target.value as TrackingType)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="imei">
                {isAm ? 'በ IMEI መከታተያ (ስማርትፎኖች)' : 'IMEI Tracking (Smartphones / Cellular)'}
              </option>
              <option value="quantity">
                {isAm ? 'በብዛት መከታተያ (ተጨማሪ ዕቃዎች)' : 'Quantity Tracking (Accessories)'}
              </option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'መግለጫ' : 'Description'}
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingCategory(null);
              }}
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

      <ConfirmDeleteModal
        open={Boolean(deletingCategory)}
        language={language}
        itemName={deletingCategory ? `${deletingCategory.nameEn} (${deletingCategory.nameAm})` : undefined}
        loading={isDeleting}
        onCancel={() => setDeletingCategory(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
