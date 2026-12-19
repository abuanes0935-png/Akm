import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getPurchaseStatusLabel, translations } from '../i18n/translations';
import { formatDateShort, formatETB } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const PurchasesPage: React.FC = () => {
  const { language, persistenceMode, purchases, suppliers, products, branches, activeBranchId, addPurchase } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [modalOpen, setModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const visiblePurchases = useMemo(
    () => purchases.filter((po) => activeBranchId === 'all' || po.branchId === activeBranchId),
    [purchases, activeBranchId]
  );

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [branchId, setBranchId] = useState(
    activeBranchId !== 'all' ? activeBranchId : branches[0]?.id ?? ''
  );
  const [productId, setProductId] = useState(products[0]?.id ?? '');
  const [quantity, setQuantity] = useState('2');
  const [unitCost, setUnitCost] = useState(String(products[0]?.purchasePrice ?? 0));
  const [paymentStatus, setPaymentStatus] = useState<'paid' | 'partial' | 'unpaid'>('paid');

  useEffect(() => {
    if (!suppliers.some((s) => s.id === supplierId)) {
      setSupplierId(suppliers[0]?.id ?? '');
    }
  }, [suppliers, supplierId]);

  useEffect(() => {
    const preferred =
      activeBranchId !== 'all' && branches.some((b) => b.id === activeBranchId)
        ? activeBranchId
        : branches[0]?.id ?? '';
    if (!branches.some((b) => b.id === branchId)) {
      setBranchId(preferred);
    }
  }, [branches, branchId, activeBranchId]);

  useEffect(() => {
    if (!products.some((p) => p.id === productId)) {
      const first = products[0];
      setProductId(first?.id ?? '');
      if (first) setUnitCost(String(first.purchasePrice));
    }
  }, [products, productId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const prod = products.find((p) => p.id === productId);
    if (!prod || !supplierId || !branchId) {
      setFormError(
        isAm
          ? 'እባክዎ አቅራቢ፣ ቅርንጫፍ እና ምርት ይምረጡ።'
          : 'Please select a supplier, branch, and product.'
      );
      return;
    }
    const qty = Math.max(1, Math.round(Number(quantity) || 1));
    const cost = Math.max(0, Math.round((Number(unitCost) || 0) * 100) / 100);
    const totalCost = Math.round(qty * cost * 100) / 100;
    setFormError(null);
    setFormNotice(null);
    setIsSubmitting(true);
    try {
      await addPurchase({
        branchId,
        supplierId,
        date: new Date().toISOString(),
        items: [{ productId: prod.id, productName: prod.name, quantity: qty, unitCost: cost }],
        totalCost,
        paymentStatus,
      });
      setModalOpen(false);
      setFormNotice(
        isAm
          ? `የግዥ ትዕዛዝ (${prod.name} ×${qty}) በትክክል ተመዝግቧል።`
          : `Purchase order recorded (${prod.name} ×${qty}).`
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
        meta={`${visiblePurchases.length} ${t.common.totalCount}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.purchases}
        subtitle={
          isAm
            ? 'የአቅራቢዎችን የክምችት ግዥ ትዕዛዞች እና የጅምላ መግዣ ወጪዎችን ይከታተሉ።'
            : 'Track supplier restock orders and wholesale intake costs.'
        }
        action={
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setModalOpen(true);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'ግዥ መዝግብ' : 'Record Purchase Order'}
          </button>
        }
      />

      {formNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{formNotice}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {visiblePurchases.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            {isAm ? 'እስካሁን የተመዘገበ የግዥ ትዕዛዝ የለም።' : 'No purchase orders recorded yet.'}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {visiblePurchases.map((po) => {
                const supplier = suppliers.find((s) => s.id === po.supplierId)?.name ?? '-';
                const statusCls =
                  po.paymentStatus === 'paid'
                    ? 'text-emerald-700'
                    : po.paymentStatus === 'unpaid'
                    ? 'text-red-700'
                    : 'text-amber-700';
                return (
                  <div key={po.id} className="space-y-1.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-slate-900">{po.reference}</p>
                        <p className="truncate text-sm font-medium text-slate-800">{supplier}</p>
                      </div>
                      <p className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatETB(po.totalCost, language)}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600">
                      {po.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                    </p>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">{formatDateShort(po.date, language)}</span>
                      <span className={`font-medium ${statusCls}`}>
                        {getPurchaseStatusLabel(po.paymentStatus, language)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'መለያ' : 'Reference'}</th>
                    <th className="px-4 py-3">{t.pages.suppliers}</th>
                    <th className="px-4 py-3">{isAm ? 'ዕቃዎች' : 'Items'}</th>
                    <th className="px-4 py-3">{t.common.date}</th>
                    <th className="px-4 py-3">{t.common.status}</th>
                    <th className="px-5 py-3 text-right">{isAm ? 'ጠቅላላ ወጪ' : 'Total Cost'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePurchases.map((po) => {
                    const supplier = suppliers.find((s) => s.id === po.supplierId)?.name ?? '-';
                    return (
                      <tr key={po.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                          {po.reference}
                        </td>
                        <td className="px-4 py-3.5 text-slate-800">{supplier}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {po.items.map((i) => `${i.productName} (×${i.quantity})`).join(', ')}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                          {formatDateShort(po.date, language)}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-slate-700">
                          {getPurchaseStatusLabel(po.paymentStatus, language)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                          {formatETB(po.totalCost, language)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => {
          if (isSubmitting) return;
          setModalOpen(false);
          setFormError(null);
        }}
        title={isAm ? 'ግዥ መዝግብ' : 'Record Purchase Order'}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{formError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'አቅራቢ' : 'Supplier'}</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t.common.branch}</label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ምርት' : 'Product'}</label>
              <select
                value={productId}
                onChange={(e) => {
                  const p = products.find((item) => item.id === e.target.value);
                  setProductId(e.target.value);
                  if (p) setUnitCost(String(p.purchasePrice));
                }}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.trackingType === 'imei' ? 'IMEI' : (isAm ? 'ብዛት' : 'Qty')})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ብዛት' : 'Quantity'}</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'የአንዱ መግዣ ዋጋ (ብር)' : 'Unit Cost (ETB)'}</label>
              <input
                type="number"
                min={0}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'የክፍያ ሁኔታ' : 'Payment Status'}</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'partial' | 'unpaid')}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="paid">{getPurchaseStatusLabel('paid', language)}</option>
                <option value="partial">{getPurchaseStatusLabel('partial', language)}</option>
                <option value="unpaid">{getPurchaseStatusLabel('unpaid', language)}</option>
              </select>
            </div>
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
