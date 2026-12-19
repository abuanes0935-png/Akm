import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Minus, Plus, Printer, Search, ShoppingCart, Smartphone, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getDeviceConditionLabel, getPaymentMethodLabel, translations } from '../i18n/translations';
import { formatReadableError } from '../lib/firebase/errors';
import type { ImeiUnit, PaymentMethod, Product, Sale, SaleItem } from '../types/shop';
import { formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { ProductImage } from '../components/ui/ProductImage';
import { Modal } from '../components/ui/Modal';
import { ReceiptModal } from '../components/ui/ReceiptModal';

export const PosSalesPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    settings,
    products,
    imeiUnits,
    customers,
    branches,
    activeBranchId,
    getProductStock,
    completeSale,
  } = useShopStore();

  const t = translations[language];
  const pt = t.pos;
  const isAm = language === 'am';

  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [discount, setDiscount] = useState<string>('0');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [imeiPickerProduct, setImeiPickerProduct] = useState<Product | null>(null);
  const [saleNotice, setSaleNotice] = useState<string | null>(null);
  const [lastSale, setLastSale] = useState<Sale | null>(null);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const cartRef = useRef<HTMLDivElement | null>(null);

  const visibleProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeBranchId !== 'all' && p.branchId !== activeBranchId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, activeBranchId, search]);

  const cartImeiIds = useMemo(
    () => new Set(cart.map((c) => c.imeiUnitId).filter((id): id is string => Boolean(id))),
    [cart]
  );

  const availableImeisForProduct = (productId: string): ImeiUnit[] => {
    return imeiUnits.filter(
      (u) =>
        u.productId === productId &&
        u.status === 'in_stock' &&
        (activeBranchId === 'all' || u.branchId === activeBranchId) &&
        !cartImeiIds.has(u.id)
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );
  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );
  const discountNum = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const total = Math.max(0, subtotal - discountNum);
  const effectivePaid =
    paymentMethod === 'credit'
      ? Math.min(total, Math.max(0, Number(paidAmount) || 0))
      : total;

  const handleAddAccessory = (product: Product) => {
    const stock = getProductStock(product.id);
    const existing = cart.find((c) => c.productId === product.id);
    const currentQty = existing ? existing.quantity : 0;
    if (!settings.allowNegativeAccessoryStock && currentQty >= stock) return;

    if (existing) {
      setCart((prev) =>
        prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item
        )
      );
    } else {
      setCart((prev) => [
        ...prev,
        {
          productId: product.id,
          productName: product.name,
          trackingType: 'quantity',
          quantity: 1,
          unitPrice: product.sellingPrice,
          costPrice: product.purchasePrice,
        },
      ]);
    }
  };

  const handlePickImei = (product: Product, unit: ImeiUnit) => {
    const lineItem: SaleItem = {
      productId: product.id,
      productName: product.name,
      trackingType: 'imei',
      quantity: 1,
      unitPrice: product.sellingPrice,
      costPrice: unit.costPrice,
      imeiUnitId: unit.id,
      imei1: unit.imei1,
      ...(unit.imei2 ? { imei2: unit.imei2 } : {}),
    };
    setCart((prev) => [...prev, lineItem]);
    setImeiPickerProduct(null);
  };

  const handleRemoveCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUpdateAccessoryQty = (index: number, delta: number) => {
    setCart((prev) => {
      const target = prev[index];
      if (!target || target.trackingType !== 'quantity') return prev;
      const nextQty = target.quantity + delta;
      if (nextQty <= 0) return prev.filter((_, idx) => idx !== index);
      if (!settings.allowNegativeAccessoryStock && nextQty > getProductStock(target.productId)) {
        return prev;
      }
      return prev.map((item, idx) => (idx === index ? { ...item, quantity: nextQty } : item));
    });
  };

  const handleCheckout = async () => {
    if (isSubmitting || cart.length === 0) return;
    setSaleError(null);
    setSaleNotice(null);
    setIsSubmitting(true);
    const branchId = activeBranchId === 'all' ? branches[0]?.id ?? 'branch-main' : activeBranchId;
    try {
      const res = await completeSale({
        branchId,
        customerId: customerId || undefined,
        items: cart,
        discount: discountNum,
        paidAmount: effectivePaid,
        paymentMethod,
      });

      if (!res.ok) {
        setSaleError(res.error ?? (isAm ? 'ሽያጩን ማጠናቀቅ አልተቻለም።' : 'Could not complete sale.'));
        return;
      }

      setCart([]);
      setDiscount('0');
      setPaidAmount('');
      setCustomerId('');
      setSaleNotice(`${res.sale?.invoiceNumber}: ${pt.saleCompleted}`);
      if (res.sale) {
        setLastSale(res.sale);
        setReceiptSale(res.sale);
      }
    } catch (err) {
      setSaleError(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={persistenceMode === 'demo' ? `${t.demoRecordBadge} · ${isAm ? 'ብር' : 'ETB'}` : (isAm ? 'ብር' : 'ETB')}
        title={pt.title}
        subtitle={pt.subtitle}
      />

      {saleNotice && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{saleNotice}</span>
          </div>
          {lastSale && (
            <button
              type="button"
              onClick={() => setReceiptSale(lastSale)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800"
            >
              <Printer className="h-3.5 w-3.5" />
              {isAm ? 'ደረሰኝ እይ' : 'View Receipt'}
            </button>
          )}
        </div>
      )}

      {cart.length > 0 && (
        <div className="sticky top-[7.75rem] z-10 flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-[#0F172A] px-3.5 py-2.5 text-white shadow-md lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <ShoppingCart className="h-4 w-4 shrink-0 text-blue-400" />
            <div className="min-w-0">
              <p className="text-[11px] text-slate-300">
                {totalCartItems} {isAm ? 'ዕቃዎች' : totalCartItems === 1 ? 'item' : 'items'}
              </p>
              <p className="truncate font-mono text-sm font-semibold tabular-nums">
                {formatETB(total, language)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="min-h-[38px] shrink-0 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            {isAm ? 'ወደ ክፍያ' : 'Checkout'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12">
        {/* Left: Product Grid */}
        <div className="space-y-4 lg:col-span-7">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.products.searchLabel}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          {visibleProducts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-xs text-slate-500">
              {t.products.noProductsFound}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleProducts.map((product) => {
                const availableCount =
                  product.trackingType === 'imei'
                    ? availableImeisForProduct(product.id).length
                    : getProductStock(product.id) -
                      (cart.find((c) => c.productId === product.id)?.quantity ?? 0);
                const isDisabled =
                  product.trackingType === 'imei'
                    ? availableCount <= 0
                    : !settings.allowNegativeAccessoryStock && availableCount <= 0;

                return (
                  <div
                    key={product.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4"
                  >
                    <div className="flex items-start gap-3">
                      <ProductImage src={product.imageUrl} alt={product.name} className="h-12 w-12" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {product.sku} · {product.trackingType === 'imei' ? 'IMEI' : (isAm ? 'ብዛት' : 'Qty')}
                        </p>
                        <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                          {formatETB(product.sellingPrice, language)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {availableCount > 0
                          ? (isAm ? `${availableCount} ይገኛል` : `${availableCount} available`)
                          : product.trackingType === 'quantity' && settings.allowNegativeAccessoryStock
                          ? (isAm ? `0 (${availableCount})` : `0 (${availableCount})`)
                          : pt.outOfStock}
                      </span>
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() =>
                          product.trackingType === 'imei'
                            ? setImeiPickerProduct(product)
                            : handleAddAccessory(product)
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                      >
                        {product.trackingType === 'imei' ? (
                          <>
                            <Smartphone className="h-3.5 w-3.5" />
                            {pt.selectImeiPrompt}
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            {pt.addToCart}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Receipt & Checkout */}
        <div
          ref={cartRef}
          className="scroll-mt-32 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-5 lg:self-start"
        >
          <h2 className="font-display text-base font-semibold text-slate-900">{pt.cartTitle}</h2>

          {cart.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{pt.emptyCart}</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {cart.map((item, idx) => (
                <div key={`${item.productId}-${item.imeiUnitId ?? idx}`} className="flex items-start justify-between gap-2.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{item.productName}</p>
                    {item.imei1 ? (
                      <p className="font-mono text-[11px] text-slate-500">
                        IMEI 1: {item.imei1}
                        {item.imei2 ? ` / ${isAm ? 'ሲም 2' : 'SIM 2'}: ${item.imei2}` : ''}
                      </p>
                    ) : (
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                          <button
                            type="button"
                            onClick={() => handleUpdateAccessoryQty(idx, -1)}
                            aria-label={isAm ? 'ብዛት ቀንስ' : 'Decrease quantity'}
                            className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-200/70"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[1.75rem] text-center font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateAccessoryQty(idx, 1)}
                            aria-label={isAm ? 'ብዛት ጨምር' : 'Increase quantity'}
                            className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-200/70"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="font-mono text-[11px] text-slate-500">
                          × {formatETB(item.unitPrice, language)}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatETB(item.unitPrice * item.quantity, language)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCartItem(idx)}
                      aria-label={isAm ? 'ዕቃ አስወግድ' : 'Remove line item'}
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {pt.customerSelect}
              </label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="">{pt.walkInCustomer}</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {pt.paymentMethod}
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
                >
                  <option value="cash">{getPaymentMethodLabel('cash', language)}</option>
                  <option value="telebirr">{getPaymentMethodLabel('telebirr', language)}</option>
                  <option value="cbe_transfer">{getPaymentMethodLabel('cbe_transfer', language)}</option>
                  <option value="credit">{getPaymentMethodLabel('credit', language)}</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">{pt.discount}</label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {paymentMethod === 'credit' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {pt.paidAmount}
                </label>
                <input
                  type="number"
                  min={0}
                  max={total}
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="0.00"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{pt.subtotal}</span>
                <span className="font-mono tabular-nums">{formatETB(subtotal, language)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-slate-900">
                <span>{pt.total}</span>
                <span className="font-mono tabular-nums">{formatETB(total, language)}</span>
              </div>
              {paymentMethod === 'credit' && (
                <div className="flex justify-between text-amber-700">
                  <span>{isAm ? 'ወደ ደንበኛ ዕዳ የሚጨመር' : 'Added to Customer Debt'}</span>
                  <span className="font-mono font-medium tabular-nums">
                    {formatETB(Math.max(0, total - effectivePaid), language)}
                  </span>
                </div>
              )}
            </div>

            {saleError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {saleError}
              </div>
            )}

            <button
              type="button"
              disabled={cart.length === 0 || isSubmitting}
              onClick={handleCheckout}
              className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              {isSubmitting ? (language === 'am' ? 'በማስቀመጥ ላይ...' : 'Processing...') : pt.completeSale}
            </button>
          </div>
        </div>
      </div>

      {/* IMEI Selection Modal */}
      <Modal
        open={Boolean(imeiPickerProduct)}
        onClose={() => setImeiPickerProduct(null)}
        title={imeiPickerProduct?.name ?? pt.selectImeiPrompt}
        subtitle={
          isAm
            ? 'ከዚህ ሽያጭ ጋር ለማያያዝ በክምችት ውስጥ ያለ IMEI ይምረጡ።'
            : 'Select an in-stock IMEI unit to bind to this sale.'
        }
      >
        {imeiPickerProduct && (
          <div className="divide-y divide-slate-100">
            {availableImeisForProduct(imeiPickerProduct.id).map((unit) => (
              <div key={unit.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-slate-900">IMEI 1: {unit.imei1}</p>
                  <p className="font-mono text-xs text-slate-500">
                    {unit.imei2 ? `IMEI 2: ${unit.imei2}` : (isAm ? 'ነጠላ ሲም' : 'Single-SIM')} · {getDeviceConditionLabel(unit.condition, language)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handlePickImei(imeiPickerProduct, unit)}
                  className="min-h-[36px] rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  {isAm ? 'ምረጥ' : 'Select Unit'}
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ReceiptModal
        receipt={receiptSale ? { kind: 'sale', sale: receiptSale } : null}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
};
