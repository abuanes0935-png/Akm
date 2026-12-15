import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { DeviceCondition, ImeiStatus, ImeiUnit } from '../types/shop';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

export const ImeiManagementPage: React.FC = () => {
  const {
    language,
    products,
    imeiUnits,
    branches,
    activeBranchId,
    registerImeiUnit,
    updateImeiStatus,
    updateImeiUnit,
    deleteImeiUnit,
  } = useShopStore();

  const t = translations[language];
  const it = t.imei;

  const smartphoneProducts = useMemo(
    () => products.filter((p) => p.trackingType === 'imei'),
    [products]
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ImeiStatus>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<ImeiUnit | null>(null);
  const [deletingUnit, setDeletingUnit] = useState<ImeiUnit | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const [form, setForm] = useState({
    productId: smartphoneProducts[0]?.id ?? '',
    branchId: branches[0]?.id ?? '',
    imei1: '',
    imei2: '',
    condition: 'brand_new' as DeviceCondition,
    status: 'in_stock' as ImeiStatus,
    costPrice: String(smartphoneProducts[0]?.purchasePrice ?? 0),
    notes: '',
  });

  useEffect(() => {
    if (editingUnit) return;
    setForm((prev) => {
      const hasProduct = smartphoneProducts.some((p) => p.id === prev.productId);
      const hasBranch = branches.some((b) => b.id === prev.branchId);
      const nextProd = hasProduct
        ? smartphoneProducts.find((p) => p.id === prev.productId)
        : smartphoneProducts[0];
      const nextBranchId = hasBranch ? prev.branchId : nextProd?.branchId ?? branches[0]?.id ?? '';
      if (hasProduct && hasBranch) return prev;
      return {
        ...prev,
        productId: nextProd?.id ?? '',
        branchId: nextBranchId,
        costPrice: hasProduct ? prev.costPrice : String(nextProd?.purchasePrice ?? 0),
      };
    });
  }, [smartphoneProducts, branches, editingUnit]);

  const selectedProduct = smartphoneProducts.find((p) => p.id === form.productId);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return imeiUnits.filter((unit) => {
      if (activeBranchId !== 'all' && unit.branchId !== activeBranchId) return false;
      if (statusFilter !== 'all' && unit.status !== statusFilter) return false;
      if (!q) return true;
      const prod = products.find((p) => p.id === unit.productId);
      return (
        unit.imei1.includes(q) ||
        (unit.imei2 && unit.imei2.includes(q)) ||
        (prod?.name.toLowerCase().includes(q) ?? false) ||
        (prod?.sku.toLowerCase().includes(q) ?? false)
      );
    });
  }, [imeiUnits, products, activeBranchId, statusFilter, search]);

  const handleProductSelect = (productId: string) => {
    const prod = smartphoneProducts.find((p) => p.id === productId);
    setForm((prev) => ({
      ...prev,
      productId,
      branchId: prod?.branchId ?? prev.branchId,
      costPrice: String(prod?.purchasePrice ?? prev.costPrice),
    }));
  };

  const openCreateModal = () => {
    setEditingUnit(null);
    setErrorKey(null);
    const defaultProd = smartphoneProducts[0];
    setForm({
      productId: defaultProd?.id ?? '',
      branchId: defaultProd?.branchId ?? branches[0]?.id ?? '',
      imei1: '',
      imei2: '',
      condition: 'brand_new',
      status: 'in_stock',
      costPrice: String(defaultProd?.purchasePrice ?? 0),
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (unit: ImeiUnit) => {
    setEditingUnit(unit);
    setErrorKey(null);
    setForm({
      productId: unit.productId,
      branchId: unit.branchId,
      imei1: unit.imei1,
      imei2: unit.imei2 ?? '',
      condition: unit.condition,
      status: unit.status,
      costPrice: String(unit.costPrice),
      notes: unit.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorKey(null);
    try {
      if (editingUnit) {
        await updateImeiUnit(editingUnit.id, {
          condition: form.condition,
          costPrice: Number(form.costPrice) || 0,
          status: form.status,
          notes: form.notes,
        });
        setEditingUnit(null);
        setModalOpen(false);
        return;
      }

      const targetProdId = form.productId || smartphoneProducts[0]?.id || '';
      const targetProd = smartphoneProducts.find((p) => p.id === targetProdId);
      const targetBranchId = targetProd?.branchId || form.branchId || branches[0]?.id || '';
      if (!targetProdId || !targetBranchId) {
        setErrorKey(
          language === 'am'
            ? 'እባክዎ መጀመሪያ የስማርትፎን ምርት እና ቅርንጫፍ ይመዝግቡ።'
            : 'Please register a smartphone product and branch first.'
        );
        return;
      }
      const res = await registerImeiUnit({
        productId: targetProdId,
        branchId: targetBranchId,
        imei1: form.imei1,
        imei2: targetProd?.dualSim ? form.imei2 : undefined,
        condition: form.condition,
        costPrice: Number(form.costPrice) || 0,
        notes: form.notes,
      });

      if (!res.ok) {
        setErrorKey(res.error ?? 'duplicateError');
        return;
      }

      setForm((prev) => ({ ...prev, imei1: '', imei2: '', notes: '' }));
      setModalOpen(false);
    } catch (err) {
      setErrorKey(err instanceof Error ? err.message : 'duplicateError');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUnit) return;
    setIsDeleting(true);
    try {
      await deleteImeiUnit(deletingUnit.id);
      setDeletingUnit(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const statusLabel = (status: ImeiStatus) => {
    switch (status) {
      case 'in_stock':
        return { text: it.statusInStock, cls: 'text-emerald-700' };
      case 'sold':
        return { text: it.statusSold, cls: 'text-slate-600' };
      case 'reserved':
        return { text: it.statusReserved, cls: 'text-blue-700' };
      case 'warranty_return':
        return { text: it.statusWarranty, cls: 'text-amber-700' };
    }
  };

  const resolvedError =
    errorKey === 'duplicateError'
      ? it.duplicateError
      : errorKey === 'invalidFormatError'
      ? it.invalidFormatError
      : errorKey === 'sameSimError'
      ? it.sameSimError
      : errorKey;

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${filteredUnits.length} ${t.common.totalCount} · Dual-SIM Ready · ${t.demoRecordBadge}`}
        title={it.title}
        subtitle={it.subtitle}
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {it.registerImei}
          </button>
        }
      />

      {/* Search & Status Tabs */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={it.searchImeiPlaceholder}
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['all', 'in_stock', 'sold', 'reserved', 'warranty_return'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[32px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? (language === 'am' ? 'ሁሉም' : 'All') : statusLabel(st).text}
            </button>
          ))}
        </div>
      </div>

      {/* IMEI Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{it.selectSmartphone}</th>
                <th className="px-4 py-3">IMEI 1 (Primary)</th>
                <th className="px-4 py-3">IMEI 2 (SIM 2)</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3 text-right">{it.costPriceLabel}</th>
                <th className="px-4 py-3">{t.common.status}</th>
                <th className="px-4 py-3">{t.common.date}</th>
                <th className="px-5 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUnits.map((unit) => {
                const prod = products.find((p) => p.id === unit.productId);
                const st = statusLabel(unit.status);
                return (
                  <tr key={unit.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{prod?.name ?? 'Unknown Device'}</p>
                      <p className="font-mono text-xs text-slate-500">{prod?.sku ?? '-'}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-900">
                      {unit.imei1}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      {unit.imei2 ?? 'Single-SIM'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 capitalize">
                      {unit.condition.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {formatETB(unit.costPrice, language)}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`Change status for ${unit.imei1}`}
                        value={unit.status}
                        onChange={(e) => void updateImeiStatus(unit.id, e.target.value as ImeiStatus)}
                        className={`rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium ${st.cls} focus:border-blue-600 focus:outline-none`}
                      >
                        <option value="in_stock">{it.statusInStock}</option>
                        <option value="reserved">{it.statusReserved}</option>
                        <option value="sold">{it.statusSold}</option>
                        <option value="warranty_return">{it.statusWarranty}</option>
                      </select>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateShort(unit.addedAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(unit)}
                          aria-label={`${t.common.edit} ${unit.imei1}`}
                          title={t.common.edit}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingUnit(unit)}
                          aria-label={`${t.common.delete} ${unit.imei1}`}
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

      {/* Register / Edit IMEI Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingUnit(null);
        }}
        title={editingUnit ? `${t.common.edit} IMEI` : it.registerImei}
        subtitle="System enforces 15-digit format and blocks duplicate IMEI 1 or IMEI 2 values."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {resolvedError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{resolvedError}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {it.selectSmartphone}
            </label>
            <select
              disabled={Boolean(editingUnit)}
              value={form.productId}
              onChange={(e) => handleProductSelect(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100 focus:border-blue-600 focus:outline-none"
            >
              {smartphoneProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{it.imei1Label}</label>
              <input
                required
                disabled={Boolean(editingUnit)}
                type="text"
                inputMode="numeric"
                maxLength={15}
                value={form.imei1}
                onChange={(e) => setForm({ ...form, imei1: e.target.value.replace(/\D/g, '') })}
                placeholder="356938104829999"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm disabled:bg-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {it.imei2Label}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={15}
                disabled={Boolean(editingUnit) || (selectedProduct ? !selectedProduct.dualSim : false)}
                value={form.imei2}
                onChange={(e) => setForm({ ...form, imei2: e.target.value.replace(/\D/g, '') })}
                placeholder={selectedProduct?.dualSim ? '356938104829998' : 'Single-SIM model'}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm disabled:bg-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {it.conditionLabel}
              </label>
              <select
                value={form.condition}
                onChange={(e) => setForm({ ...form, condition: e.target.value as DeviceCondition })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="brand_new">Brand New (Sealed)</option>
                <option value="open_box">Open Box</option>
                <option value="used">Pre-Owned / Used</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {it.costPriceLabel}
              </label>
              <input
                required
                type="number"
                min={0}
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            {editingUnit && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {t.common.status}
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as ImeiStatus })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="in_stock">{it.statusInStock}</option>
                  <option value="reserved">{it.statusReserved}</option>
                  <option value="sold">{it.statusSold}</option>
                  <option value="warranty_return">{it.statusWarranty}</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{it.notesLabel}</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Batch, supplier, or box seal inspection note"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingUnit(null);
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
        open={Boolean(deletingUnit)}
        language={language}
        itemName={
          deletingUnit
            ? `IMEI ${deletingUnit.imei1}${deletingUnit.imei2 ? ` / ${deletingUnit.imei2}` : ''}`
            : undefined
        }
        loading={isDeleting}
        onCancel={() => setDeletingUnit(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
