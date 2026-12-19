import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getImeiStatusLabel, getWarrantyStatusLabel, translations } from '../i18n/translations';
import type { WarrantyStatus } from '../types/shop';
import { formatDateShort } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const WarrantyPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    activeBranchId,
    warranties,
    products,
    imeiUnits,
    customers,
    branches,
    addWarrantyClaim,
    updateWarrantyStatus,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [modalOpen, setModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  const defaultBranchId =
    activeBranchId !== 'all' ? activeBranchId : branches[0]?.id ?? '';

  const [form, setForm] = useState({
    branchId: defaultBranchId,
    productId: products[0]?.id ?? '',
    imeiUnitId: '',
    customerId: customers[0]?.id ?? '',
    issueDescription: '',
    warrantyExpiry: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      branchId: branches.some((b) => b.id === prev.branchId) ? prev.branchId : defaultBranchId,
      productId: products.some((p) => p.id === prev.productId) ? prev.productId : products[0]?.id ?? '',
      customerId: customers.some((c) => c.id === prev.customerId) ? prev.customerId : customers[0]?.id ?? '',
    }));
  }, [branches, defaultBranchId, products, customers]);

  const visibleWarranties = useMemo(
    () => warranties.filter((w) => activeBranchId === 'all' || w.branchId === activeBranchId),
    [warranties, activeBranchId]
  );

  const openCreateModal = () => {
    setFormError(null);
    setForm({
      branchId: defaultBranchId,
      productId: products[0]?.id ?? '',
      imeiUnitId: '',
      customerId: customers[0]?.id ?? '',
      issueDescription: '',
      warrantyExpiry: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const handleStatusChange = async (id: string, status: WarrantyStatus) => {
    setPageError(null);
    setPageNotice(null);
    try {
      await updateWarrantyStatus(id, status);
    } catch (err) {
      setPageError(formatReadableError(err, language));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!form.productId || !form.customerId) {
      setFormError(
        isAm ? 'እባክዎ ደንበኛ እና ምርት ይምረጡ።' : 'Please select a customer and product.'
      );
      return;
    }
    const matchedUnit = imeiUnits.find((u) => u.id === form.imeiUnitId);
    setFormError(null);
    setPageError(null);
    setPageNotice(null);
    setIsSubmitting(true);
    try {
      await addWarrantyClaim({
        branchId: form.branchId || defaultBranchId || 'branch-main',
        productId: form.productId,
        imeiUnitId: matchedUnit?.id,
        imei1: matchedUnit?.imei1,
        customerId: form.customerId,
        issueDescription: form.issueDescription.trim(),
        status: 'intake',
        warrantyExpiry: form.warrantyExpiry,
      });
      setForm((prev) => ({ ...prev, issueDescription: '', imeiUnitId: '' }));
      setModalOpen(false);
      setPageNotice(
        isAm ? 'የዋስትና ጥያቄው በትክክል ተመዝግቧል።' : 'Warranty claim logged successfully.'
      );
    } catch (err) {
      setFormError(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${visibleWarranties.length} ${t.common.totalCount}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.warranty}
        subtitle={
          isAm
            ? 'የስልክ ጥገና አቀባበል፣ የ IMEI ዋስትና ማረጋገጫ እና የአቅራቢ ተመላሽ ሁኔታን ይመዝግቡ።'
            : 'Log device service intake, IMEI warranty verification, and supplier RMA status.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'አዲስ የዋስትና ጥያቄ' : 'New Warranty Claim'}
          </button>
        }
      />

      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{pageError}</span>
        </div>
      )}

      {pageNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{pageNotice}</span>
        </div>
      )}

      {visibleWarranties.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ገና የተመዘገበ የዋስትና ጥያቄ የለም።' : 'No warranty claims logged yet.'}
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {visibleWarranties.map((w) => {
              const prod = products.find((p) => p.id === w.productId)?.name ?? '-';
              const cust = customers.find((c) => c.id === w.customerId)?.name ?? '-';
              return (
                <div key={w.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-blue-700">{w.claimNumber}</p>
                      <p className="truncate text-sm font-semibold text-slate-900">{prod}</p>
                      <p className="break-all font-mono text-[11px] text-slate-500">
                        {w.imei1 ? `IMEI: ${w.imei1}` : (isAm ? 'ተጨማሪ ዕቃ / ያለ IMEI' : 'Accessory / Non-IMEI')}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-500">
                      {formatDateShort(w.warrantyExpiry, language)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    <span className="font-medium text-slate-900">{cust}:</span> {w.issueDescription}
                  </p>
                  <select
                    aria-label={`${isAm ? 'ሁኔታ' : 'Status for'} ${w.claimNumber}`}
                    value={w.status}
                    onChange={(e) => void handleStatusChange(w.id, e.target.value as WarrantyStatus)}
                    className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-800"
                  >
                    <option value="intake">{getWarrantyStatusLabel('intake', language)}</option>
                    <option value="diagnosing">{getWarrantyStatusLabel('diagnosing', language)}</option>
                    <option value="supplier_rma">{getWarrantyStatusLabel('supplier_rma', language)}</option>
                    <option value="resolved">{getWarrantyStatusLabel('resolved', language)}</option>
                  </select>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'ጥያቄ #' : 'Claim #'}</th>
                    <th className="px-4 py-3">{isAm ? 'ስልክ እና IMEI' : 'Device & IMEI'}</th>
                    <th className="px-4 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                    <th className="px-4 py-3">{isAm ? 'ችግሩ' : 'Issue'}</th>
                    <th className="px-4 py-3">{isAm ? 'የሚያበቃበት ቀን' : 'Expires'}</th>
                    <th className="px-5 py-3">{t.common.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleWarranties.map((w) => {
                    const prod = products.find((p) => p.id === w.productId)?.name ?? '-';
                    const cust = customers.find((c) => c.id === w.customerId)?.name ?? '-';
                    return (
                      <tr key={w.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                          {w.claimNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900">{prod}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {w.imei1 ? `IMEI: ${w.imei1}` : (isAm ? 'ተጨማሪ ዕቃ / ያለ IMEI' : 'Accessory / Non-IMEI')}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700">{cust}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">{w.issueDescription}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateShort(w.warrantyExpiry, language)}
                        </td>
                        <td className="px-5 py-3.5">
                          <select
                            aria-label={`${isAm ? 'ሁኔታ' : 'Status for'} ${w.claimNumber}`}
                            value={w.status}
                            onChange={(e) => void handleStatusChange(w.id, e.target.value as WarrantyStatus)}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                          >
                            <option value="intake">{getWarrantyStatusLabel('intake', language)}</option>
                            <option value="diagnosing">{getWarrantyStatusLabel('diagnosing', language)}</option>
                            <option value="supplier_rma">{getWarrantyStatusLabel('supplier_rma', language)}</option>
                            <option value="resolved">{getWarrantyStatusLabel('resolved', language)}</option>
                          </select>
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
          if (isSubmitting) return;
          setModalOpen(false);
          setFormError(null);
        }}
        title={isAm ? 'የዋስትና ጥያቄ መዝግብ' : 'Log Warranty Claim'}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{formError}</span>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ደንበኛ' : 'Customer'}</label>
            <select
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ምርት' : 'Product'}</label>
            <select
              value={form.productId}
              onChange={(e) => setForm({ ...form, productId: e.target.value, imeiUnitId: '' })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የተያያዘ IMEI (አማራጭ)' : 'Linked IMEI (Optional)'}
            </label>
            <select
              value={form.imeiUnitId}
              onChange={(e) => setForm({ ...form, imeiUnitId: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
            >
              <option value="">{isAm ? 'የለም / ተጨማሪ ዕቃ' : 'None / Accessory'}</option>
              {imeiUnits
                .filter((u) => u.productId === form.productId)
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.imei1} ({getImeiStatusLabel(u.status, language)})
                  </option>
                ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {branches.length > 1 && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">{t.common.branch}</label>
                <select
                  value={form.branchId}
                  onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className={branches.length > 1 ? '' : 'sm:col-span-2'}>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'ዋስትና የሚያበቃበት ቀን' : 'Warranty Expiry Date'}
              </label>
              <input
                type="date"
                required
                value={form.warrantyExpiry}
                onChange={(e) => setForm({ ...form, warrantyExpiry: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የችግሩ ዝርዝር' : 'Issue Description'}
            </label>
            <textarea
              required
              rows={3}
              value={form.issueDescription}
              onChange={(e) => setForm({ ...form, issueDescription: e.target.value })}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setModalOpen(false);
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
    </div>
  );
};
