import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { Customer } from '../types/shop';
import { formatETB } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

export const CustomersPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    customers,
    branches,
    activeBranchId,
    addCustomer,
    updateCustomer,
    deleteCustomer,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<Customer | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const defaultBranchId =
    activeBranchId !== 'all' ? activeBranchId : branches[0]?.id ?? '';

  const [form, setForm] = useState({
    branchId: defaultBranchId,
    name: '',
    phone: '',
    email: '',
    address: '',
    creditLimit: '30000',
    notes: '',
  });

  useEffect(() => {
    setForm((prev) =>
      branches.some((b) => b.id === prev.branchId)
        ? prev
        : { ...prev, branchId: defaultBranchId }
    );
  }, [branches, defaultBranchId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (activeBranchId !== 'all' && c.branchId !== activeBranchId) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
    });
  }, [customers, activeBranchId, search]);

  const openCreateModal = () => {
    setEditingCustomer(null);
    setFormError(null);
    setForm({
      branchId: defaultBranchId,
      name: '',
      phone: '',
      email: '',
      address: '',
      creditLimit: '30000',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (cust: Customer) => {
    setEditingCustomer(cust);
    setFormError(null);
    setForm({
      branchId: cust.branchId,
      name: cust.name,
      phone: cust.phone,
      email: cust.email ?? '',
      address: cust.address === '-' ? '' : cust.address,
      creditLimit: String(cust.creditLimit),
      notes: cust.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !form.name.trim()) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (editingCustomer) {
        await updateCustomer(editingCustomer.id, {
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          address: form.address.trim() || '-',
          creditLimit: Math.max(0, Math.round((Number(form.creditLimit) || 0) * 100) / 100),
          notes: form.notes.trim() || undefined,
        });
      } else {
        await addCustomer({
          branchId: form.branchId || defaultBranchId || 'branch-main',
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || undefined,
          address: form.address.trim() || '-',
          creditLimit: Math.max(0, Math.round((Number(form.creditLimit) || 0) * 100) / 100),
          outstandingDebt: 0,
          notes: form.notes.trim() || undefined,
        });
      }
      setEditingCustomer(null);
      setForm({
        branchId: defaultBranchId,
        name: '',
        phone: '',
        email: '',
        address: '',
        creditLimit: '30000',
        notes: '',
      });
      setModalOpen(false);
    } catch (err) {
      setFormError(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingCustomer) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteCustomer(deletingCustomer.id);
      setDeletingCustomer(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
      setDeletingCustomer(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${filtered.length} ${t.common.totalCount}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.customers}
        subtitle={
          isAm
            ? 'የችርቻሮ እና የንዑስ አከፋፋይ ደንበኞች የብድር ገደብ እና ያልተከፈለ ዕዳ መዝገብ።'
            : 'Retail and sub-dealer profiles with credit limits and active balances.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'ደንበኛ ጨምር' : 'Add Customer'}
          </button>
        }
      />

      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{pageError}</span>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isAm ? 'የደንበኛ ስም ወይም ስልክ ቁጥር ይፈልጉ...' : 'Search customer name or phone...'}
          className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ምንም ደንበኛ አልተገኘም።' : 'No customers found.'}
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {filtered.map((c) => (
              <div key={c.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{c.name}</p>
                    <p className="font-mono text-xs text-slate-700">{c.phone}</p>
                    <p className="truncate text-xs text-slate-500">{c.address}</p>
                  </div>
                  <div className="inline-flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(c)}
                      aria-label={`${t.common.edit} ${c.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCustomer(c)}
                      aria-label={`${t.common.delete} ${c.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                  <span className="text-slate-500">
                    {isAm ? 'ገደብ' : 'Limit'}:{' '}
                    <span className="font-mono text-slate-700">{formatETB(c.creditLimit, language)}</span>
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      c.outstandingDebt > 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {isAm ? 'ዕዳ' : 'Debt'}: {formatETB(c.outstandingDebt, language)}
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
                    <th className="px-5 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                    <th className="px-4 py-3">{isAm ? 'ስልክ / አድራሻ' : 'Phone / Address'}</th>
                    <th className="px-4 py-3 text-right">{isAm ? 'የብድር ገደብ' : 'Credit Limit'}</th>
                    <th className="px-4 py-3 text-right">{isAm ? 'ያልተከፈለ ዕዳ' : 'Outstanding Debt'}</th>
                    <th className="px-5 py-3 text-right">{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">{c.notes ?? c.email ?? '-'}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-xs text-slate-800">{c.phone}</p>
                        <p className="text-xs text-slate-500">{c.address}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {formatETB(c.creditLimit, language)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                        <span className={c.outstandingDebt > 0 ? 'text-red-700' : 'text-emerald-700'}>
                          {formatETB(c.outstandingDebt, language)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(c)}
                            aria-label={`${t.common.edit} ${c.name}`}
                            title={t.common.edit}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingCustomer(c)}
                            aria-label={`${t.common.delete} ${c.name}`}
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
          if (isSubmitting) return;
          setModalOpen(false);
          setEditingCustomer(null);
          setFormError(null);
        }}
        title={
          editingCustomer
            ? (isAm ? 'ደንበኛ አስተካክል' : `${t.common.edit} Customer`)
            : (isAm ? 'ደንበኛ መዝግብ' : 'Register Customer')
        }
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{formError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ሙሉ ስም' : 'Full Name'}</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ስልክ' : 'Phone'}</label>
              <input
                required
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+251 9..."
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የብድር ገደብ (ብር)' : 'Credit Limit (ETB)'}
              </label>
              <input
                type="number"
                min={0}
                value={form.creditLimit}
                onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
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
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'አድራሻ' : 'Address'}</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ማስታወሻ' : 'Notes'}</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setModalOpen(false);
                setEditingCustomer(null);
                setFormError(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 disabled:opacity-60"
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
        open={Boolean(deletingCustomer)}
        language={language}
        itemName={deletingCustomer ? `${deletingCustomer.name} (${deletingCustomer.phone})` : undefined}
        loading={isDeleting}
        onCancel={() => setDeletingCustomer(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
