import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getDeviceConditionLabel, translations } from '../i18n/translations';
import type { DeviceCondition, ImeiStatus, ImeiUnit } from '../types/shop';
import { formatDateShort, formatETB } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

export const ImeiManagementPage: React.FC = () => {
  const {
    language,
    persistenceMode,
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
  const isAm = language === 'am';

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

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

  const normalizedImei1 = form.imei1.trim().replace(/\D/g, '');
  const normalizedImei2 = selectedProduct?.dualSim ? form.imei2.trim().replace(/\D/g, '') : '';

  const findExistingMatch = (imei: string): ImeiUnit | undefined => {
    if (!/^[0-9]{15}$/.test(imei)) return undefined;
    return imeiUnits.find((u) => {
      if (editingUnit && u.id === editingUnit.id) return false;
      const u1 = u.imei1.replace(/\D/g, '');
      const u2 = u.imei2?.replace(/\D/g, '') ?? '';
      return u1 === imei || (u2 !== '' && u2 === imei);
    });
  };

  const imei1Conflict = !editingUnit ? findExistingMatch(normalizedImei1) : undefined;
  const imei2Conflict =
    !editingUnit && normalizedImei2 ? findExistingMatch(normalizedImei2) : undefined;
  const sameSimConflict =
    !editingUnit && Boolean(normalizedImei1 && normalizedImei2 && normalizedImei1 === normalizedImei2);
  const hasLiveDuplicate = Boolean(imei1Conflict || imei2Conflict || sameSimConflict);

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
    if (isSubmitting) return;
    setErrorKey(null);

    if (!editingUnit) {
      if (!/^[0-9]{15}$/.test(normalizedImei1)) {
        setErrorKey('invalidFormatError');
        return;
      }
      if (normalizedImei2 && !/^[0-9]{15}$/.test(normalizedImei2)) {
        setErrorKey('invalidFormatError');
        return;
      }
      if (sameSimConflict) {
        setErrorKey('sameSimError');
        return;
      }
      if (imei1Conflict || imei2Conflict) {
        setErrorKey('duplicateError');
        return;
      }
    }

    setIsSubmitting(true);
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
        imei1: normalizedImei1,
        imei2: targetProd?.dualSim && normalizedImei2 ? normalizedImei2 : undefined,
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
      setErrorKey(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUnit) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteImeiUnit(deletingUnit.id);
      setDeletingUnit(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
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
        meta={`${filteredUnits.length} ${t.common.totalCount} · ${isAm ? 'ባለሁለት ሲም ዝግጁ' : 'Dual-SIM Ready'}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={it.title}
        subtitle={it.subtitle}
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {it.registerImei}
          </button>
        }
      />

      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{pageError}</span>
        </div>
      )}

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

        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
          {(['all', 'in_stock', 'sold', 'reserved', 'warranty_return'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] shrink-0 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap sm:min-h-[32px] ${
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

      {/* IMEI Ledger */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filteredUnits.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            {isAm ? 'ምንም የ IMEI መዝገብ አልተገኘም።' : 'No IMEI units match the current filter.'}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {filteredUnits.map((unit) => {
                const prod = products.find((p) => p.id === unit.productId);
                const st = statusLabel(unit.status);
                return (
                  <div key={unit.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {prod?.name ?? (isAm ? 'ያልታወቀ ስልክ' : 'Unknown Device')}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {prod?.sku ?? '-'} · {getDeviceConditionLabel(unit.condition, language)}
                        </p>
                      </div>
                      <p className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatETB(unit.costPrice, language)}
                      </p>
                    </div>
                    <div className="space-y-0.5 rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs">
                      <p className="font-medium text-slate-900">IMEI 1: {unit.imei1}</p>
                      <p className="text-slate-600">
                        IMEI 2: {unit.imei2 ?? (isAm ? 'ነጠላ ሲም' : 'Single-SIM')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`${isAm ? 'ሁኔታ ቀይር' : 'Change status for'} ${unit.imei1}`}
                        value={unit.status}
                        onChange={(e) => void updateImeiStatus(unit.id, e.target.value as ImeiStatus)}
                        className={`min-h-[40px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium ${st.cls} focus:border-blue-600 focus:outline-none`}
                      >
                        <option value="in_stock">{it.statusInStock}</option>
                        <option value="reserved">{it.statusReserved}</option>
                        <option value="sold">{it.statusSold}</option>
                        <option value="warranty_return">{it.statusWarranty}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => openEditModal(unit)}
                        aria-label={`${t.common.edit} ${unit.imei1}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingUnit(unit)}
                        aria-label={`${t.common.delete} ${unit.imei1}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-400">{formatDateShort(unit.addedAt, language)}</p>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{it.selectSmartphone}</th>
                <th className="px-4 py-3">{isAm ? 'IMEI 1 (ዋና)' : 'IMEI 1 (Primary)'}</th>
                <th className="px-4 py-3">{isAm ? 'IMEI 2 (ሲም 2)' : 'IMEI 2 (SIM 2)'}</th>
                <th className="px-4 py-3">{isAm ? 'ሁኔታ' : 'Condition'}</th>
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
                      <p className="font-medium text-slate-900">{prod?.name ?? (isAm ? 'ያልታወቀ ስልክ' : 'Unknown Device')}</p>
                      <p className="font-mono text-xs text-slate-500">{prod?.sku ?? '-'}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-medium text-slate-900">
                      {unit.imei1}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">
                      {unit.imei2 ?? (isAm ? 'ነጠላ ሲም' : 'Single-SIM')}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {getDeviceConditionLabel(unit.condition, language)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                      {formatETB(unit.costPrice, language)}
                    </td>
                    <td className="px-4 py-3.5">
                      <select
                        aria-label={`${isAm ? 'ሁኔታ ቀይር' : 'Change status for'} ${unit.imei1}`}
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
                      {formatDateShort(unit.addedAt, language)}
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
          </>
        )}
      </div>

      {/* Register / Edit IMEI Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (isSubmitting) return;
          setModalOpen(false);
          setEditingUnit(null);
          setErrorKey(null);
        }}
        title={editingUnit ? (isAm ? 'IMEI አስተካክል' : `${t.common.edit} IMEI`) : it.registerImei}
        subtitle={
          isAm
            ? 'ይህ ገጽ አማራጭ ነው — በግል IMEI መከታተል ሲፈልጉ ብቻ ይመዝግቡ። ሲስተሙ ባለ 15 አሃዝ IMEI ያረጋግጣል እንዲሁም የተደገመ ይከለክላል።'
            : 'Optional — use this when tracking individual serial numbers. System enforces 15 digits and blocks duplicate IMEIs.'
        }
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
                className={`min-h-[40px] w-full rounded-lg border px-3 font-mono text-sm disabled:bg-slate-100 focus:outline-none ${
                  imei1Conflict || sameSimConflict
                    ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                    : 'border-slate-300 focus:border-blue-600'
                }`}
              />
              {imei1Conflict && (
                <p className="mt-1 text-[11px] font-medium text-red-700">
                  {isAm
                    ? `ቀድሞ ተመዝግቧል፡ ${products.find((p) => p.id === imei1Conflict.productId)?.name ?? 'ስልክ'} (${statusLabel(imei1Conflict.status).text})`
                    : `Already registered: ${products.find((p) => p.id === imei1Conflict.productId)?.name ?? 'Device'} (${statusLabel(imei1Conflict.status).text})`}
                </p>
              )}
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
                placeholder={selectedProduct?.dualSim ? '356938104829998' : (isAm ? 'ነጠላ ሲም ሞዴል' : 'Single-SIM model')}
                className={`min-h-[40px] w-full rounded-lg border px-3 font-mono text-sm disabled:bg-slate-100 focus:outline-none ${
                  imei2Conflict || sameSimConflict
                    ? 'border-red-400 bg-red-50/40 focus:border-red-600'
                    : 'border-slate-300 focus:border-blue-600'
                }`}
              />
              {imei2Conflict && (
                <p className="mt-1 text-[11px] font-medium text-red-700">
                  {isAm
                    ? `ቀድሞ ተመዝግቧል፡ ${products.find((p) => p.id === imei2Conflict.productId)?.name ?? 'ስልክ'} (${statusLabel(imei2Conflict.status).text})`
                    : `Already registered: ${products.find((p) => p.id === imei2Conflict.productId)?.name ?? 'Device'} (${statusLabel(imei2Conflict.status).text})`}
                </p>
              )}
              {sameSimConflict && !imei2Conflict && (
                <p className="mt-1 text-[11px] font-medium text-red-700">
                  {it.sameSimError}
                </p>
              )}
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
                <option value="brand_new">{getDeviceConditionLabel('brand_new', language)}</option>
                <option value="open_box">{getDeviceConditionLabel('open_box', language)}</option>
                <option value="used">{getDeviceConditionLabel('used', language)}</option>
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
              placeholder={isAm ? 'ባች፣ አቅራቢ ወይም የሳጥን ማህተም ማስታወሻ' : 'Batch, supplier, or box seal inspection note'}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setModalOpen(false);
                setEditingUnit(null);
                setErrorKey(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 disabled:opacity-60"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (!editingUnit && hasLiveDuplicate)}
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? (isAm ? 'በማስቀመጥ ላይ...' : 'Saving...') : t.common.save}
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
