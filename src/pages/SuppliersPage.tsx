import React, { useState } from 'react';
import { AlertCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { Supplier } from '../types/shop';
import { formatETB } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

export const SuppliersPage: React.FC = () => {
  const { language, persistenceMode, suppliers, addSupplier, updateSupplier, deleteSupplier } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const defaultCity = isAm ? 'አዲስ አበባ' : 'Addis Ababa';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deletingSupplier, setDeletingSupplier] = useState<Supplier | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    city: defaultCity,
    balancePayable: '0',
  });

  const openCreateModal = () => {
    setEditingSupplier(null);
    setFormError(null);
    setForm({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      city: defaultCity,
      balancePayable: '0',
    });
    setModalOpen(true);
  };

  const openEditModal = (sup: Supplier) => {
    setEditingSupplier(sup);
    setFormError(null);
    setForm({
      name: sup.name,
      contactPerson: sup.contactPerson === '-' ? '' : sup.contactPerson,
      phone: sup.phone === '-' ? '' : sup.phone,
      email: sup.email === '-' ? '' : sup.email,
      city: sup.city === '-' ? defaultCity : sup.city,
      balancePayable: String(sup.balancePayable),
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);
    const payload = {
      name: form.name.trim(),
      contactPerson: form.contactPerson.trim() || '-',
      phone: form.phone.trim() || '-',
      email: form.email.trim() || '-',
      city: form.city.trim() || '-',
      balancePayable: Math.max(0, Number(form.balancePayable) || 0),
    };
    try {
      if (editingSupplier) {
        await updateSupplier(editingSupplier.id, payload);
      } else {
        await addSupplier(payload);
      }
      setEditingSupplier(null);
      setForm({
        name: '',
        contactPerson: '',
        phone: '',
        email: '',
        city: defaultCity,
        balancePayable: '0',
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingSupplier) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteSupplier(deletingSupplier.id);
      setDeletingSupplier(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
      setDeletingSupplier(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${suppliers.length} ${t.common.totalCount}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.suppliers}
        subtitle={
          isAm
            ? 'የጅምላ አቅራቢዎች፣ አስመጪዎች እና የሚከፈል ቀሪ ዕዳ ክትትል።'
            : 'Wholesalers, import distributors, and payable balance tracking.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'አቅራቢ ጨምር' : 'Add Supplier'}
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

      {suppliers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ገና የተመዘገበ አቅራቢ የለም።' : 'No suppliers added yet.'}
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {suppliers.map((s) => (
              <div key={s.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{s.name}</p>
                    <p className="truncate text-xs text-slate-600">
                      {s.contactPerson} · {s.city}
                    </p>
                    <p className="font-mono text-xs text-slate-500">{s.phone}</p>
                  </div>
                  <div className="inline-flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      aria-label={`${t.common.edit} ${s.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingSupplier(s)}
                      aria-label={`${t.common.delete} ${s.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                  <span className="text-slate-500">{isAm ? 'የሚከፈል ቀሪ ዕዳ' : 'Balance Payable'}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatETB(s.balancePayable, language)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'የአቅራቢ ስም' : 'Supplier Name'}</th>
                    <th className="px-4 py-3">{isAm ? 'ተጠሪ / ስልክ' : 'Contact'}</th>
                    <th className="px-4 py-3">{isAm ? 'ከተማ' : 'City'}</th>
                    <th className="px-4 py-3 text-right">{isAm ? 'የሚከፈል ቀሪ ዕዳ' : 'Balance Payable'}</th>
                    <th className="px-5 py-3 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {suppliers.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.email}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="text-xs font-medium text-slate-800">{s.contactPerson}</p>
                        <p className="font-mono text-xs text-slate-500">{s.phone}</p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">{s.city}</td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatETB(s.balancePayable, language)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(s)}
                            aria-label={`${t.common.edit} ${s.name}`}
                            title={t.common.edit}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingSupplier(s)}
                            aria-label={`${t.common.delete} ${s.name}`}
                            title={t.common.delete}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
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
          setEditingSupplier(null);
        }}
        title={
          editingSupplier
            ? (isAm ? 'አቅራቢ አስተካክል' : `${t.common.edit} Supplier`)
            : (isAm ? 'አቅራቢ ጨምር' : 'Add Supplier')
        }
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'የድርጅት ስም' : 'Company Name'}</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ተጠሪ' : 'Contact Person'}</label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ስልክ' : 'Phone'}</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ኢሜይል' : 'Email'}</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ከተማ' : 'City'}</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የሚከፈል ቀሪ ዕዳ (ብር)' : 'Balance Payable (ETB)'}
              </label>
              <input
                type="number"
                step="any"
                min={0}
                value={form.balancePayable}
                onChange={(e) => setForm({ ...form, balancePayable: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingSupplier(null);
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
        open={Boolean(deletingSupplier)}
        language={language}
        itemName={deletingSupplier?.name}
        loading={isDeleting}
        onCancel={() => setDeletingSupplier(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
