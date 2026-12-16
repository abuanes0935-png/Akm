import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getImeiStatusLabel, getWarrantyStatusLabel, translations } from '../i18n/translations';
import type { WarrantyStatus } from '../types/shop';
import { formatDateShort } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const WarrantyPage: React.FC = () => {
  const {
    language,
    persistenceMode,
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

  const [form, setForm] = useState({
    branchId: branches[0]?.id ?? '',
    productId: products[0]?.id ?? '',
    imeiUnitId: '',
    customerId: customers[0]?.id ?? '',
    issueDescription: '',
    warrantyExpiry: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      branchId: branches.some((b) => b.id === prev.branchId) ? prev.branchId : branches[0]?.id ?? '',
      productId: products.some((p) => p.id === prev.productId) ? prev.productId : products[0]?.id ?? '',
      customerId: customers.some((c) => c.id === prev.customerId) ? prev.customerId : customers[0]?.id ?? '',
    }));
  }, [branches, products, customers]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.productId || !form.customerId) return;
    const matchedUnit = imeiUnits.find((u) => u.id === form.imeiUnitId);
    addWarrantyClaim({
      branchId: form.branchId || branches[0]?.id || 'branch-main',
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
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${warranties.length} ${t.common.totalCount}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.warranty}
        subtitle={
          isAm
            ? 'የስልክ ጥገና አቀባበል፣ የ IMEI ዋስትና ማረጋገጫ እና የአቅራቢ ተመላሽ ሁኔታን ይመዝግቡ።'
            : 'Log device service intake, IMEI warranty verification, and supplier RMA status.'
        }
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'አዲስ የዋስትና ጥያቄ' : 'New Warranty Claim'}
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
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
              {warranties.map((w) => {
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
                        onChange={(e) => updateWarrantyStatus(w.id, e.target.value as WarrantyStatus)}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={isAm ? 'የዋስትና ጥያቄ መዝግብ' : 'Log Warranty Claim'}>
        <form onSubmit={handleSubmit} className="space-y-4">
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
              onClick={() => setModalOpen(false)}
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
