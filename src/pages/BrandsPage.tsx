import React, { useState } from 'react';
import { AlertCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { Brand } from '../types/shop';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

export const BrandsPage: React.FC = () => {
  const { language, persistenceMode, brands, products, addBrand, updateBrand, deleteBrand } =
    useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [deletingBrand, setDeletingBrand] = useState<Brand | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [supportNote, setSupportNote] = useState('');

  const openCreateModal = () => {
    setEditingBrand(null);
    setFormError(null);
    setName('');
    setCountry('');
    setSupportNote('');
    setModalOpen(true);
  };

  const openEditModal = (brand: Brand) => {
    setEditingBrand(brand);
    setFormError(null);
    setName(brand.name);
    setCountry(brand.country === '-' ? '' : brand.country);
    setSupportNote(brand.supportNote === '-' ? '' : brand.supportNote);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);
    const payload = {
      name: name.trim(),
      country: country.trim() || '-',
      supportNote: supportNote.trim() || '-',
    };
    try {
      if (editingBrand) {
        await updateBrand(editingBrand.id, payload);
      } else {
        await addBrand(payload);
      }
      setEditingBrand(null);
      setName('');
      setCountry('');
      setSupportNote('');
      setModalOpen(false);
    } catch (err) {
      setFormError(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingBrand) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteBrand(deletingBrand.id);
      setDeletingBrand(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
      setDeletingBrand(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${brands.length} ${t.common.totalCount} · ${t.demoRecordBadge}`
            : `${brands.length} ${t.common.totalCount}`
        }
        title={t.pages.brands}
        subtitle={
          isAm
            ? 'የስማርትፎን አምራቾችን እና የተጨማሪ ዕቃ ብራንዶችን ከዋስትና ማስታወሻ ጋር ያስተዳድሩ።'
            : 'Manage smartphone manufacturers and accessory OEMs with warranty partner notes.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {t.common.add} {t.products.brand}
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

      {brands.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ገና የተመዘገበ ብራንድ የለም።' : 'No brands added yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((brand) => {
            const productCount = products.filter((p) => p.brandId === brand.id).length;
            return (
              <div key={brand.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">{brand.name}</h3>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {productCount} {isAm ? 'ምርቶች' : 'SKUs'}
                    </span>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(brand)}
                      aria-label={`${t.common.edit} ${brand.name}`}
                      title={t.common.edit}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 sm:h-8 sm:w-8"
                    >
                      <Pencil className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingBrand(brand)}
                      aria-label={`${t.common.delete} ${brand.name}`}
                      title={t.common.delete}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700 sm:h-8 sm:w-8"
                    >
                      <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {isAm ? 'ሀገር' : 'Origin'}: {brand.country}
                </p>
                <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
                  {brand.supportNote}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingBrand(null);
        }}
        title={`${editingBrand ? t.common.edit : t.common.add} ${t.products.brand}`}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የብራንድ ስም' : 'Brand Name'}
            </label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'ሀገር' : 'Country'}
            </label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የአገልግሎት / ዋስትና ማስታወሻ' : 'Service / Warranty Note'}
            </label>
            <input
              type="text"
              value={supportNote}
              onChange={(e) => setSupportNote(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingBrand(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isSubmitting ? (isAm ? 'በማስቀመጥ ላይ...' : 'Saving...') : t.common.save}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deletingBrand)}
        language={language}
        itemName={deletingBrand?.name}
        loading={isDeleting}
        onCancel={() => setDeletingBrand(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
