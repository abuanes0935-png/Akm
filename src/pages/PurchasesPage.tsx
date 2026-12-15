import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const PurchasesPage: React.FC = () => {
  const { language, purchases, suppliers, products, branches, addPurchase } = useShopStore();
  const t = translations[language];
  const [modalOpen, setModalOpen] = useState(false);

  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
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
    if (!branches.some((b) => b.id === branchId)) {
      setBranchId(branches[0]?.id ?? '');
    }
  }, [branches, branchId]);

  useEffect(() => {
    if (!products.some((p) => p.id === productId)) {
      const first = products[0];
      setProductId(first?.id ?? '');
      if (first) setUnitCost(String(first.purchasePrice));
    }
  }, [products, productId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === productId);
    if (!prod || !supplierId || !branchId) return;
    const qty = Math.max(1, Number(quantity) || 1);
    const cost = Math.max(0, Number(unitCost) || 0);
    addPurchase({
      branchId,
      supplierId,
      date: new Date().toISOString(),
      items: [{ productId: prod.id, productName: prod.name, quantity: qty, unitCost: cost }],
      totalCost: qty * cost,
      paymentStatus,
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${purchases.length} ${t.common.totalCount} · ${t.demoRecordBadge}`}
        title={t.pages.purchases}
        subtitle="Track supplier restock orders and wholesale intake costs."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Record Purchase Order
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Reference</th>
                <th className="px-4 py-3">{t.pages.suppliers}</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">{t.common.date}</th>
                <th className="px-4 py-3">{t.common.status}</th>
                <th className="px-5 py-3 text-right">Total Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((po) => {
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
                      {formatDateShort(po.date)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium capitalize text-slate-700">
                      {po.paymentStatus}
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
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Purchase Order">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Supplier</label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">Product</label>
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
                    {p.name} ({p.trackingType === 'imei' ? 'IMEI' : 'Qty'})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Quantity</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Unit Cost (ETB)</label>
              <input
                type="number"
                min={0}
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Payment Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as 'paid' | 'partial' | 'unpaid')}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="paid">Paid</option>
                <option value="partial">Partial</option>
                <option value="unpaid">Unpaid (Payable)</option>
              </select>
            </div>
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
