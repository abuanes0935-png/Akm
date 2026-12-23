import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Pencil, Plus, Search, Smartphone, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { formatETB, isValidImei } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
import type { Product, TrackingType } from '../types/shop';
import { PageHeader } from '../components/ui/PageHeader';
import { ProductImage } from '../components/ui/ProductImage';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';
import { EmptyState } from '../components/ui/EmptyState';

const PRESET_PRODUCT_IMAGES = [
  { labelEn: 'Flagship Titanium Phone', labelAm: 'ፕሮ ታይታኒየም ስማርትፎን', url: '/src/assets/images/phone_pro_titanium_1797272586021.jpg' },
  { labelEn: 'Obsidian Android Phone', labelAm: 'ጥቁር አንድሮይድ ስማርትፎን', url: '/src/assets/images/phone_obsidian_android_1797272588201.jpg' },
  { labelEn: 'Midnight Blue Phone', labelAm: 'ሰማያዊ ስማርትፎን', url: '/src/assets/images/phone_blue_midrange_1797272586971.jpg' },
  { labelEn: 'Wireless Earbuds', labelAm: 'ዋየርለስ ኤርባድስ', url: '/src/assets/images/accessory_earbuds_case_1797272586755.jpg' },
  { labelEn: 'USB-C Fast Charger', labelAm: 'ፈጣን ቻርጀር (USB-C)', url: '/src/assets/images/accessory_fast_charger_1797272586684.jpg' },
];

interface InlineImeiEntry {
  imei1: string;
  imei2: string;
}

export const ProductsPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    products,
    brands,
    categories,
    branches,
    activeBranchId,
    getProductStock,
    addProduct,
    updateProduct,
    deleteProduct,
    addBrand,
    addCategory,
    addBranch,
    registerImeiUnit,
    isDuplicateImei,
    setupStarterCatalog,
    setCurrentPage,
  } = useShopStore();

  const t = translations[language];
  const pt = t.products;
  const it = t.imei;
  const isAm = language === 'am';

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [trackingFilter, setTrackingFilter] = useState<'all' | TrackingType>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [useNewBrand, setUseNewBrand] = useState(brands.length === 0);
  const [newBrandName, setNewBrandName] = useState('');
  const [useNewCategory, setUseNewCategory] = useState(categories.length === 0);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [useNewBranch, setUseNewBranch] = useState(branches.length === 0);
  const [newBranchName, setNewBranchName] = useState('');

  const [imeiEntries, setImeiEntries] = useState<InlineImeiEntry[]>([]);

  const [form, setForm] = useState({
    branchId: activeBranchId !== 'all' ? activeBranchId : branches[0]?.id ?? '',
    name: '',
    sku: '',
    brandId: brands[0]?.id ?? '',
    categoryId: categories[0]?.id ?? '',
    model: '',
    color: '',
    ram: '8GB',
    storage: '256GB',
    purchasePrice: '',
    sellingPrice: '',
    barcode: '',
    imageUrl: PRESET_PRODUCT_IMAGES[0].url,
    trackingType: (categories[0]?.trackingType ?? 'imei') as TrackingType,
    stockQuantity: '0',
    lowStockThreshold: '2',
    dualSim: true,
  });

  // Sync dropdown selections when workspace data loads or new items are added
  useEffect(() => {
    setUseNewBrand(brands.length === 0);
    setForm((prev) => {
      const valid = brands.some((b) => b.id === prev.brandId);
      return valid ? prev : { ...prev, brandId: brands[0]?.id ?? '' };
    });
  }, [brands]);

  useEffect(() => {
    setUseNewCategory(categories.length === 0);
    setForm((prev) => {
      const valid = categories.some((c) => c.id === prev.categoryId);
      if (valid) return prev;
      const firstCat = categories[0];
      return {
        ...prev,
        categoryId: firstCat?.id ?? '',
        trackingType: firstCat ? firstCat.trackingType : prev.trackingType,
      };
    });
  }, [categories]);

  useEffect(() => {
    setUseNewBranch(branches.length === 0);
    if (branches.length === 0) {
      setNewBranchName((prev) => prev || (language === 'am' ? 'ዋና ቅርንጫፍ' : 'Main Storefront'));
    }
    setForm((prev) => {
      const preferredId =
        activeBranchId !== 'all' && branches.some((b) => b.id === activeBranchId)
          ? activeBranchId
          : branches[0]?.id ?? '';
      const valid = branches.some((b) => b.id === prev.branchId);
      return valid ? prev : { ...prev, branchId: preferredId };
    });
  }, [branches, activeBranchId, language]);

  const parsedQty = Math.max(0, Math.min(20, Math.floor(Number(form.stockQuantity) || 0)));

  useEffect(() => {
    if (form.trackingType !== 'imei') {
      setImeiEntries([]);
      return;
    }
    setImeiEntries((prev) => {
      if (prev.length === parsedQty) return prev;
      if (prev.length > parsedQty) return prev.slice(0, parsedQty);
      return [
        ...prev,
        ...Array.from({ length: parsedQty - prev.length }, () => ({ imei1: '', imei2: '' })),
      ];
    });
  }, [parsedQty, form.trackingType]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeBranchId !== 'all' && p.branchId !== activeBranchId) return false;
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (brandFilter !== 'all' && p.brandId !== brandFilter) return false;
      if (trackingFilter !== 'all' && p.trackingType !== trackingFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, activeBranchId, categoryFilter, brandFilter, trackingFilter, searchQuery]);

  const handleCategoryChange = (catId: string) => {
    const cat = categories.find((c) => c.id === catId);
    setForm((prev) => ({
      ...prev,
      categoryId: catId,
      trackingType: cat ? cat.trackingType : prev.trackingType,
      dualSim: cat?.trackingType === 'imei' ? prev.dualSim : false,
    }));
  };

  const handleImeiEntryChange = (index: number, field: keyof InlineImeiEntry, value: string) => {
    const digitsOnly = value.replace(/\D/g, '').slice(0, 15);
    setImeiEntries((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: digitsOnly } : row))
    );
  };

  const openModal = () => {
    setEditingProduct(null);
    setFormError(null);
    setUseNewBrand(brands.length === 0);
    setUseNewCategory(categories.length === 0);
    setUseNewBranch(branches.length === 0);
    setImeiEntries([]);
    const defaultCategory = categories[0];
    setForm({
      branchId:
        activeBranchId !== 'all' && branches.some((b) => b.id === activeBranchId)
          ? activeBranchId
          : branches[0]?.id ?? '',
      name: '',
      sku: '',
      brandId: brands[0]?.id ?? '',
      categoryId: defaultCategory?.id ?? '',
      model: '',
      color: '',
      ram: '8GB',
      storage: '256GB',
      purchasePrice: '',
      sellingPrice: '',
      barcode: '',
      imageUrl: PRESET_PRODUCT_IMAGES[0].url,
      trackingType: (defaultCategory?.trackingType ?? 'imei') as TrackingType,
      stockQuantity: '0',
      lowStockThreshold: '2',
      dualSim: true,
    });
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditingProduct(product);
    setFormError(null);
    setUseNewBrand(false);
    setUseNewCategory(false);
    setUseNewBranch(false);
    setNewBrandName('');
    setNewCategoryName('');
    setNewBranchName('');
    setImeiEntries([]);
    setForm({
      branchId: product.branchId,
      name: product.name,
      sku: product.sku,
      brandId: product.brandId,
      categoryId: product.categoryId,
      model: product.model === '-' ? '' : product.model,
      color: product.color === '-' ? '' : product.color,
      ram: product.ram === '-' ? '8GB' : product.ram,
      storage: product.storage === '-' ? '256GB' : product.storage,
      purchasePrice: String(product.purchasePrice),
      sellingPrice: String(product.sellingPrice),
      barcode: product.barcode,
      imageUrl: product.imageUrl || PRESET_PRODUCT_IMAGES[0].url,
      trackingType: product.trackingType,
      stockQuantity: String(product.stockQuantity),
      lowStockThreshold: String(product.lowStockThreshold),
      dualSim: product.dualSim,
    });
    setModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteProduct(deletingProduct.id);
      setDeletingProduct(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
      setDeletingProduct(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.name.trim() || !form.sku.trim()) {
      setFormError(
        language === 'am'
          ? 'የምርት ስም እና SKU መለያ ያስፈልጋሉ።'
          : 'Product name and SKU are required.'
      );
      return;
    }

    if (
      products.some(
        (p) =>
          p.id !== editingProduct?.id &&
          p.sku.toLowerCase() === form.sku.trim().toLowerCase()
      )
    ) {
      setFormError(
        language === 'am'
          ? 'ይህ SKU መለያ ቀድሞ ተመዝግቧል።'
          : 'A product with this SKU already exists in the catalog.'
      );
      return;
    }

    // Validate Brand / Category / Branch inputs before writing anything
    const needsNewBrand = useNewBrand || brands.length === 0;
    const needsNewCategory = useNewCategory || categories.length === 0;
    const needsNewBranch = useNewBranch || branches.length === 0;

    if (needsNewBrand && !newBrandName.trim()) {
      setFormError(
        language === 'am' ? 'እባክዎ የብራንድ ስም ያስገቡ።' : 'Please enter a brand name.'
      );
      return;
    }
    if (!needsNewBrand && !form.brandId) {
      setFormError(language === 'am' ? 'እባክዎ ብራንድ ይምረጡ።' : 'Please select a brand.');
      return;
    }
    if (needsNewCategory && !newCategoryName.trim()) {
      setFormError(
        language === 'am' ? 'እባክዎ የምድብ ስም ያስገቡ።' : 'Please enter a category name.'
      );
      return;
    }
    if (!needsNewCategory && !form.categoryId) {
      setFormError(language === 'am' ? 'እባክዎ ምድብ ይምረጡ።' : 'Please select a category.');
      return;
    }
    if (needsNewBranch && !newBranchName.trim()) {
      setFormError(
        language === 'am' ? 'እባክዎ የቅርንጫፍ ስም ያስገቡ።' : 'Please enter a branch name.'
      );
      return;
    }
    if (!needsNewBranch && !form.branchId) {
      setFormError(language === 'am' ? 'እባክዎ ቅርንጫፍ ይምረጡ።' : 'Please select a branch.');
      return;
    }

    // Validate only filled IMEI entries (IMEI is optional — blank rows are skipped)
    const filledImeiEntries =
      !editingProduct && form.trackingType === 'imei'
        ? imeiEntries
            .map((entry, idx) => ({
              idx,
              imei1: entry.imei1.trim(),
              imei2: entry.imei2.trim(),
            }))
            .filter((entry) => entry.imei1.length > 0 || entry.imei2.length > 0)
        : [];
    const parsedInitialQty = Math.max(0, Number(form.stockQuantity) || 0);
    const saveAsQuantityWithoutImei =
      !editingProduct &&
      form.trackingType === 'imei' &&
      parsedInitialQty > 0 &&
      filledImeiEntries.length === 0;
    const effectiveTrackingType: TrackingType = saveAsQuantityWithoutImei
      ? 'quantity'
      : form.trackingType;

    if (filledImeiEntries.length > 0) {
      const batchImeis = new Set<string>();
      for (const { idx, imei1, imei2 } of filledImeiEntries) {
        if (!imei1 || !isValidImei(imei1)) {
          setFormError(`${pt.unitLabel} #${idx + 1}: ${it.invalidFormatError}`);
          return;
        }
        if (imei2 && !isValidImei(imei2)) {
          setFormError(`${pt.unitLabel} #${idx + 1}: ${it.invalidFormatError}`);
          return;
        }
        if (imei2 && imei1 === imei2) {
          setFormError(`${pt.unitLabel} #${idx + 1}: ${it.sameSimError}`);
          return;
        }
        if (batchImeis.has(imei1) || isDuplicateImei(imei1)) {
          setFormError(`${pt.unitLabel} #${idx + 1}: ${it.duplicateError}`);
          return;
        }
        batchImeis.add(imei1);
        if (imei2) {
          if (batchImeis.has(imei2) || isDuplicateImei(imei2)) {
            setFormError(`${pt.unitLabel} #${idx + 1}: ${it.duplicateError}`);
            return;
          }
          batchImeis.add(imei2);
        }
      }
    }

    setIsSubmitting(true);
    try {
      let resolvedBrandId = form.brandId;
      if (needsNewBrand) {
        const existingBrand = brands.find(
          (b) => b.name.trim().toLowerCase() === newBrandName.trim().toLowerCase()
        );
        if (existingBrand) {
          resolvedBrandId = existingBrand.id;
        } else {
          const createdBrand = await addBrand({
            name: newBrandName.trim(),
            country: '-',
            supportNote: '-',
          });
          resolvedBrandId = createdBrand.id;
        }
      }

      let resolvedCategoryId = form.categoryId;
      if (needsNewCategory) {
        const existingCategory = categories.find(
          (c) =>
            c.nameEn.trim().toLowerCase() === newCategoryName.trim().toLowerCase() ||
            c.nameAm.trim().toLowerCase() === newCategoryName.trim().toLowerCase()
        );
        if (existingCategory) {
          resolvedCategoryId = existingCategory.id;
        } else {
          const createdCat = await addCategory({
            nameEn: newCategoryName.trim(),
            nameAm: newCategoryName.trim(),
            trackingType: form.trackingType,
            description: '',
          });
          resolvedCategoryId = createdCat.id;
        }
      }

      let resolvedBranchId = form.branchId;
      if (needsNewBranch) {
        const existingBranch = branches.find(
          (b) => b.name.trim().toLowerCase() === newBranchName.trim().toLowerCase()
        );
        if (existingBranch) {
          resolvedBranchId = existingBranch.id;
        } else {
          const codeSlug = newBranchName
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, '')
            .slice(0, 6);
          const createdBranch = await addBranch({
            name: newBranchName.trim(),
            code: `${codeSlug || 'BR'}-${String(branches.length + 1).padStart(2, '0')}`,
            city: isAm ? 'አዲስ አበባ' : 'Addis Ababa',
            address: isAm ? 'ዋና መንገድ' : 'Main Street',
            isPrimary: branches.length === 0,
          });
          resolvedBranchId = createdBranch.id;
        }
      }

      if (editingProduct) {
        const res = await updateProduct(editingProduct.id, {
          branchId: resolvedBranchId,
          name: form.name,
          sku: form.sku,
          brandId: resolvedBrandId,
          categoryId: resolvedCategoryId,
          model: form.model,
          color: form.color,
          ram: form.trackingType === 'imei' ? form.ram : '-',
          storage: form.trackingType === 'imei' ? form.storage : '-',
          purchasePrice: Number(form.purchasePrice) || 0,
          sellingPrice: Number(form.sellingPrice) || 0,
          barcode: form.barcode,
          imageUrl: form.imageUrl,
          stockQuantity:
            form.trackingType === 'quantity' ? Math.max(0, Number(form.stockQuantity) || 0) : 0,
          lowStockThreshold: Number(form.lowStockThreshold) || 2,
          dualSim: form.trackingType === 'imei' ? form.dualSim : false,
        });

        if (!res.ok || !res.product) {
          setFormError(res.error ?? (isAm ? 'ምርቱን ማዘመን አልተቻለም።' : 'Could not update product.'));
          return;
        }

        const unitProfit = (res.product.sellingPrice || 0) - (res.product.purchasePrice || 0);
        setModalOpen(false);
        setEditingProduct(null);
        setSaveNotice(
          `${res.product.name} — ${pt.demoSaveNotice} (${pt.margin}: ${formatETB(unitProfit, language)})`
        );
        return;
      }

      const res = await addProduct({
        branchId: resolvedBranchId,
        name: form.name,
        sku: form.sku,
        brandId: resolvedBrandId,
        categoryId: resolvedCategoryId,
        model: form.model,
        color: form.color,
        ram: form.trackingType === 'imei' ? form.ram : '-',
        storage: form.trackingType === 'imei' ? form.storage : '-',
        purchasePrice: Number(form.purchasePrice) || 0,
        sellingPrice: Number(form.sellingPrice) || 0,
        barcode: form.barcode.trim(),
        imageUrl: form.imageUrl,
        trackingType: effectiveTrackingType,
        stockQuantity: effectiveTrackingType === 'quantity' ? parsedInitialQty : 0,
        lowStockThreshold: Number(form.lowStockThreshold) || 2,
        dualSim: effectiveTrackingType === 'imei' ? form.dualSim : false,
      });

      if (!res.ok || !res.product) {
        setFormError(res.error ?? (isAm ? 'ምርቱን መመዝገብ አልተቻለም።' : 'Could not register product.'));
        return;
      }

      // Register only the IMEI entries the user chose to fill in
      if (effectiveTrackingType === 'imei' && filledImeiEntries.length > 0) {
        for (const entry of filledImeiEntries) {
          const imeiRes = await registerImeiUnit({
            productId: res.product.id,
            branchId: resolvedBranchId,
            imei1: entry.imei1,
            imei2: form.dualSim && entry.imei2 ? entry.imei2 : undefined,
            condition: 'brand_new',
            costPrice: Number(form.purchasePrice) || 0,
          });
          if (!imeiRes.ok) {
            setFormError(
              imeiRes.error === 'duplicateError'
                ? it.duplicateError
                : imeiRes.error === 'invalidFormatError'
                ? it.invalidFormatError
                : imeiRes.error ?? (isAm ? 'IMEI መመዝገብ አልተቻለም።' : 'Failed to register IMEI.')
            );
            return;
          }
        }
      }

      const unitProfit = (res.product.sellingPrice || 0) - (res.product.purchasePrice || 0);
      setModalOpen(false);
      setSaveNotice(
        `${res.product.name} — ${pt.demoSaveNotice} (${pt.margin}: ${formatETB(unitProfit, language)})`
      );
      setNewBrandName('');
      setNewCategoryName('');
      setImeiEntries([]);
      setForm((prev) => ({
        ...prev,
        branchId: resolvedBranchId,
        brandId: resolvedBrandId,
        categoryId: resolvedCategoryId,
        name: '',
        sku: '',
        model: '',
        color: '',
        purchasePrice: '',
        sellingPrice: '',
        barcode: '',
        stockQuantity: '0',
      }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : (isAm ? 'ምርቱን ማስቀመጥ አልተቻለም።' : 'Failed to save product.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const missingWorkspaceBasics =
    persistenceMode === 'firebase' &&
    (branches.length === 0 || brands.length === 0 || categories.length === 0);

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${filteredProducts.length} ${t.common.totalCount} · ${t.demoRecordBadge}`
            : `${filteredProducts.length} ${t.common.totalCount}`
        }
        title={pt.title}
        subtitle={pt.subtitle}
        action={
          <button
            type="button"
            onClick={openModal}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {pt.addProduct}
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

      {missingWorkspaceBasics && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {language === 'am'
                ? 'መነሻ ቅርንጫፍ፣ ምድቦች እና ብራንዶች ገና አልተፈጠሩም'
                : 'Starter branch, categories, and brands are not created yet'}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {language === 'am'
                ? 'በአንድ ጠቅታ መነሻ ቅንብር መፍጠር ወይም ከታች "አዲስ ምርት መዝግብ" ውስጥ በቀጥታ መጻፍ ይችላሉ።'
                : 'Create starter defaults in one click, or type your own branch, brand, and category directly inside Register Product.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void setupStarterCatalog()}
            className="min-h-[38px] shrink-0 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            {language === 'am' ? 'መነሻ ውቅር ፍጠር' : 'Create Starter Setup'}
          </button>
        </div>
      )}

      {saveNotice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <span>{saveNotice}</span>
          <button
            type="button"
            onClick={() => setSaveNotice(null)}
            className="font-medium text-emerald-800 underline"
          >
            {language === 'am' ? 'ዝጋ' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={pt.searchLabel}
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex w-full items-center overflow-x-auto rounded-lg bg-slate-100 p-1 sm:w-auto">
            {(['all', 'imei', 'quantity'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTrackingFilter(mode)}
                className={`min-h-[36px] flex-1 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap sm:min-h-[32px] sm:flex-none ${
                  trackingFilter === mode
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mode === 'all'
                  ? language === 'am'
                    ? 'ሁሉም'
                    : 'All'
                  : mode === 'imei'
                  ? pt.smartphonesOnly
                  : pt.accessoriesOnly}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
            <select
              aria-label={pt.category}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[44px] min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none sm:min-h-[40px]"
            >
              <option value="all">{pt.allCategories}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {language === 'am' ? c.nameAm : c.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label={pt.brand}
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="min-h-[44px] min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none sm:min-h-[40px]"
            >
              <option value="all">{pt.allBrands}</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {filteredProducts.length === 0 ? (
        <EmptyState
          title={pt.noProductsFound}
          description={pt.subtitle}
          actionLabel={pt.addProduct}
          onAction={openModal}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredProducts.map((product) => {
              const brand = brands.find((b) => b.id === product.brandId)?.name ?? '-';
              const cat = categories.find((c) => c.id === product.categoryId);
              const catName = cat ? (language === 'am' ? cat.nameAm : cat.nameEn) : '-';
              const stock = getProductStock(product.id);
              const lowStock = stock <= product.lowStockThreshold;
              const unitProfit = product.sellingPrice - product.purchasePrice;
              const marginPct =
                product.sellingPrice > 0 ? Math.round((unitProfit / product.sellingPrice) * 100) : 0;

              return (
                <div key={product.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <ProductImage src={product.imageUrl} alt={product.name} className="h-12 w-12 shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {brand} · {catName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {product.sku}
                          {product.trackingType === 'imei' ? ` · ${product.ram}/${product.storage}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        aria-label={`${t.common.edit} ${product.name}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingProduct(product)}
                        aria-label={`${t.common.delete} ${product.name}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <div>
                      <p className="text-[10px] text-slate-500">{pt.sellingPrice}</p>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatETB(product.sellingPrice, language)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">{pt.margin}</p>
                      <p className={`font-mono font-semibold tabular-nums ${unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {marginPct}%
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-slate-500">{pt.stock}</p>
                      <p className={`font-mono font-semibold tabular-nums ${lowStock ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {stock} {lowStock ? (isAm ? '· ዝቅ' : '· Low') : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {pt.purchasePrice}:{' '}
                      <span className="font-mono tabular-nums">{formatETB(product.purchasePrice, language)}</span>
                    </span>
                    {product.trackingType === 'imei' ? (
                      <button
                        type="button"
                        onClick={() => setCurrentPage('imei')}
                        className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
                      >
                        <Smartphone className="h-3.5 w-3.5" />
                        IMEI
                      </button>
                    ) : (
                      <span>{pt.quantityLabel}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">{pt.productName}</th>
                  <th className="px-4 py-3">
                    {pt.sku} / {pt.barcode}
                  </th>
                  <th className="px-4 py-3">
                    {pt.ram} / {pt.storage}
                  </th>
                  <th className="px-4 py-3">{pt.trackingMode}</th>
                  <th className="px-4 py-3 text-right">{pt.purchasePrice}</th>
                  <th className="px-4 py-3 text-right">{pt.sellingPrice}</th>
                  <th className="px-4 py-3 text-right">{pt.margin}</th>
                  <th className="px-4 py-3 text-right">{pt.stock}</th>
                  <th className="px-5 py-3 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((product) => {
                  const brand = brands.find((b) => b.id === product.brandId)?.name ?? '-';
                  const cat = categories.find((c) => c.id === product.categoryId);
                  const catName = cat ? (language === 'am' ? cat.nameAm : cat.nameEn) : '-';
                  const stock = getProductStock(product.id);
                  const lowStock = stock <= product.lowStockThreshold;

                  return (
                    <tr key={product.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <ProductImage src={product.imageUrl} alt={product.name} className="h-11 w-11" />
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900">{product.name}</p>
                            <p className="text-xs text-slate-500">
                              {brand} · {catName} · {product.model} · {product.color}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-xs font-medium text-slate-800">{product.sku}</p>
                        <p className="font-mono text-[11px] text-slate-500">{product.barcode}</p>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {product.trackingType === 'imei'
                          ? `${product.ram} / ${product.storage}`
                          : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {product.trackingType === 'imei' ? (
                          <button
                            type="button"
                            onClick={() => setCurrentPage('imei')}
                            className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            IMEI {product.dualSim ? (isAm ? '(ባለሁለት ሲም)' : '(Dual-SIM)') : (isAm ? '(ነጠላ ሲም)' : '(Single)')}
                          </button>
                        ) : (
                          <span>{pt.quantityLabel}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatETB(product.purchasePrice, language)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatETB(product.sellingPrice, language)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        {(() => {
                          const unitProfit = product.sellingPrice - product.purchasePrice;
                          const marginPct =
                            product.sellingPrice > 0
                              ? Math.round((unitProfit / product.sellingPrice) * 100)
                              : 0;
                          return (
                            <span className={unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                              {unitProfit >= 0 ? '+' : ''}
                              {formatETB(unitProfit, language)} ({marginPct}%)
                            </span>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                        <span className={lowStock ? 'text-amber-700' : 'text-emerald-700'}>
                          {stock} {lowStock ? (isAm ? '· ዝቅተኛ' : '· Low') : ''}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(product)}
                            aria-label={`${t.common.edit} ${product.name}`}
                            title={t.common.edit}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProduct(product)}
                            aria-label={`${t.common.delete} ${product.name}`}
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
      )}

      {/* Register / Edit Product Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingProduct(null);
        }}
        title={editingProduct ? pt.editProduct : pt.addProduct}
        subtitle={pt.subtitle}
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.productName}</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={isAm ? 'ለምሳሌ፡ Samsung Galaxy A55 5G 256GB' : 'e.g. Samsung Galaxy A55 5G 256GB'}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.sku}</label>
              <input
                required
                type="text"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="SAM-A55-256-NVY"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.barcode}</label>
              <input
                type="text"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder={isAm ? 'አማራጭ (ባዶ መተው ይችላሉ)' : 'Optional (leave blank if none)'}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Brand: select existing OR type inline */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">{pt.brand}</label>
                {brands.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseNewBrand((v) => !v)}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    {useNewBrand ? pt.useExistingInline : pt.addNewInline}
                  </button>
                )}
              </div>
              {useNewBrand || brands.length === 0 ? (
                <input
                  required
                  type="text"
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder={pt.newBrandPlaceholder}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              ) : (
                <select
                  value={form.brandId}
                  onChange={(e) => setForm({ ...form, brandId: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Category: select existing OR type inline */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">{pt.category}</label>
                {categories.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseNewCategory((v) => !v)}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    {useNewCategory ? pt.useExistingInline : pt.addNewInline}
                  </button>
                )}
              </div>
              {useNewCategory || categories.length === 0 ? (
                <input
                  required
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder={pt.newCategoryPlaceholder}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              ) : (
                <select
                  value={form.categoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {language === 'am' ? c.nameAm : c.nameEn}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.model}</label>
              <input
                type="text"
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                placeholder="SM-A556E/DS"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.color}</label>
              <input
                type="text"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                placeholder={isAm ? 'ለምሳሌ፡ ጥቁር / ሰማያዊ' : 'Awesome Navy'}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.trackingMode}</label>
              <select
                disabled={Boolean(editingProduct)}
                value={form.trackingType}
                onChange={(e) => setForm({ ...form, trackingType: e.target.value as TrackingType })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm disabled:bg-slate-100 focus:border-blue-600 focus:outline-none"
              >
                <option value="imei">{pt.imeiTracked}</option>
                <option value="quantity">{pt.quantityTracked}</option>
              </select>
            </div>

            {/* Branch: select existing OR type inline */}
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">{t.common.branch}</label>
                {branches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseNewBranch((v) => !v)}
                    className="text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    {useNewBranch ? pt.useExistingInline : pt.addNewInline}
                  </button>
                )}
              </div>
              {useNewBranch || branches.length === 0 ? (
                <input
                  required
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  placeholder={pt.newBranchPlaceholder}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                />
              ) : (
                <select
                  value={form.branchId}
                  onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {form.trackingType === 'imei' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">{pt.ram}</label>
                  <input
                    type="text"
                    value={form.ram}
                    onChange={(e) => setForm({ ...form, ram: e.target.value })}
                    placeholder="8GB"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">{pt.storage}</label>
                  <input
                    type="text"
                    value={form.storage}
                    onChange={(e) => setForm({ ...form, storage: e.target.value })}
                    placeholder="256GB"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </>
            )}

            {/* Quantity input (hidden when editing an IMEI-tracked phone, which manages units in IMEI page) */}
            {(!editingProduct || form.trackingType === 'quantity') && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {form.trackingType === 'imei' ? pt.quantityLabel : pt.initialQuantity}
                </label>
                <input
                  type="number"
                  min={0}
                  max={form.trackingType === 'imei' ? 20 : undefined}
                  value={form.stockQuantity}
                  onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  {form.trackingType === 'imei' ? pt.imeiUnitsCountHint : pt.quantityStockHint}
                </p>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {pt.lowStockThreshold}
              </label>
              <input
                type="number"
                min={1}
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            {form.trackingType === 'imei' && (
              <div className="sm:col-span-2">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.dualSim}
                    onChange={(e) => setForm({ ...form, dualSim: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  {pt.dualSimSupport}
                </label>
              </div>
            )}

            {!editingProduct && form.trackingType === 'imei' && imeiEntries.length > 0 && (
              <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 sm:col-span-2">
                <p className="text-xs font-semibold text-slate-800">
                  {language === 'am'
                    ? `የእያንዳንዱ ስልክ IMEI ቁጥር (${imeiEntries.length} ${pt.unitLabel} · አማራጭ)`
                    : `Device IMEI Numbers (${imeiEntries.length} ${pt.unitLabel} · Optional)`}
                </p>
                <p className="text-[11px] text-slate-500">
                  {language === 'am'
                    ? 'IMEI ባዶ ከተዉት ስልኩ በብዛት ተመዝግቦ ወዲያውኑ መሸጥ ይችላል። ካስገቡ ግን ባለ 15-አሃዝ እና ያልተደገመ መሆን አለበት።'
                    : 'Leave blank to save stock by quantity and sell immediately. If entered, each IMEI must be 15 unique digits.'}
                </p>
                <div className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
                  {imeiEntries.map((entry, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-2"
                    >
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          {pt.unitLabel} #{idx + 1} · {it.imei1Label}{' '}
                          <span className="font-normal text-slate-400">
                            ({isAm ? 'አማራጭ' : 'Optional'})
                          </span>
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={15}
                          value={entry.imei1}
                          onChange={(e) => handleImeiEntryChange(idx, 'imei1', e.target.value)}
                          placeholder={isAm ? 'አማራጭ (15 አሃዝ)' : 'Optional (15 digits)'}
                          className="min-h-[36px] w-full rounded-md border border-slate-300 px-2.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                      {form.dualSim && (
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            {pt.unitLabel} #{idx + 1} · {it.imei2Label}
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={15}
                            value={entry.imei2}
                            onChange={(e) => handleImeiEntryChange(idx, 'imei2', e.target.value)}
                            placeholder="356789112345679"
                            className="min-h-[36px] w-full rounded-md border border-slate-300 px-2.5 font-mono text-xs focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {pt.purchasePrice}
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={form.purchasePrice}
                onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {pt.sellingPrice}
              </label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={form.sellingPrice}
                onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            {(form.purchasePrice !== '' || form.sellingPrice !== '') && (
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:col-span-2 sm:grid-cols-3">
                {(() => {
                  const buy = Math.max(0, Number(form.purchasePrice) || 0);
                  const sell = Math.max(0, Number(form.sellingPrice) || 0);
                  const qty = Math.max(0, Math.floor(Number(form.stockQuantity) || 0));
                  const unitProfit = sell - buy;
                  const marginPct = sell > 0 ? Math.round((unitProfit / sell) * 100) : 0;
                  const totalCost = buy * qty;
                  const totalExpectedProfit = unitProfit * qty;
                  return (
                    <>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          {language === 'am' ? 'ትርፍ በአንድ ፍሬ' : 'Unit Profit'}
                        </p>
                        <p
                          className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                            unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {unitProfit >= 0 ? '+' : ''}
                          {formatETB(unitProfit, language)} ({marginPct}%)
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          {language === 'am' ? 'ጠቅላላ የግዥ ዋጋ' : 'Total Stock Cost'}
                        </p>
                        <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatETB(totalCost, language)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          {language === 'am' ? 'ጠቅላላ የሚጠበቅ ትርፍ' : 'Total Expected Profit'}
                        </p>
                        <p
                          className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                            totalExpectedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {totalExpectedProfit >= 0 ? '+' : ''}
                          {formatETB(totalExpectedProfit, language)}
                        </p>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{pt.imageUrl}</label>
              <select
                value={form.imageUrl}
                onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                {PRESET_PRODUCT_IMAGES.map((img) => (
                  <option key={img.url} value={img.url}>
                    {isAm ? img.labelAm : img.labelEn}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingProduct(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {pt.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isSubmitting ? (language === 'am' ? 'በማስቀመጥ ላይ...' : 'Saving...') : pt.saveProduct}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDeleteModal
        open={Boolean(deletingProduct)}
        language={language}
        itemName={deletingProduct ? `${deletingProduct.name} (${deletingProduct.sku})` : undefined}
        loading={isDeleting}
        onCancel={() => setDeletingProduct(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
