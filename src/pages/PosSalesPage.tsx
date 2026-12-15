import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Search, Smartphone, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { ImeiUnit, PaymentMethod, Product, SaleItem } from '../types/shop';
import { formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { ProductImage } from '../components/ui/ProductImage';
import { Modal } from '../components/ui/Modal';

export const PosSalesPage: React.FC = () => {
  const {
    language,
    persistenceMode,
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

  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [customerId, setCustomerId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [discount, setDiscount] = useState<string>('0');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [imeiPickerProduct, setImeiPickerProduct] = useState<Product | null>(null);
  const [saleNotice, setSaleNotice] = useState<string | null>(null);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      (u) => u.productId === productId && u.status === 'in_stock' && !cartImeiIds.has(u.id)
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [cart]
  );
  const discountNum = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - discountNum);
  const effectivePaid =
    paymentMethod === 'credit'
      ? Math.min(total, Math.max(0, Number(paidAmount) || 0))
      : total;

  const handleAddAccessory = (product: Product) => {
    const stock = getProductStock(product.id);
    const existing = cart.find((c) => c.productId === product.id);
    const currentQty = existing ? existing.quantity : 0;
    if (currentQty >= stock) return;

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
    setCart((prev) => [
      ...prev,
      {
        productId: product.id,
        productName: product.name,
        trackingType: 'imei',
        quantity: 1,
        unitPrice: product.sellingPrice,
        costPrice: unit.costPrice,
        imeiUnitId: unit.id,
        imei1: unit.imei1,
        imei2: unit.imei2,
      },
    ]);
    setImeiPickerProduct(null);
  };

  const handleRemoveCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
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
        setSaleError(res.error ?? 'Could not complete sale.');
        return;
      }

      setCart([]);
      setDiscount('0');
      setPaidAmount('');
      setCustomerId('');
      setSaleNotice(`${res.sale?.invoiceNumber}: ${pt.saleCompleted}`);
    } catch (err) {
      setSaleError(err instanceof Error ? err.message : 'Could not complete sale.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={persistenceMode === 'demo' ? `${t.demoRecordBadge} · ETB` : 'ETB'}
        title={pt.title}
        subtitle={pt.subtitle}
      />

      {saleNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{saleNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {visibleProducts.map((product) => {
              const availableCount =
                product.trackingType === 'imei'
                  ? availableImeisForProduct(product.id).length
                  : getProductStock(product.id) -
                    (cart.find((c) => c.productId === product.id)?.quantity ?? 0);

              return (
                <div
                  key={product.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start gap-3">
                    <ProductImage src={product.imageUrl} alt={product.name} className="h-12 w-12" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{product.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {product.sku} · {product.trackingType === 'imei' ? 'IMEI' : 'Qty'}
                      </p>
                      <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                        {formatETB(product.sellingPrice, language)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {availableCount > 0 ? `${availableCount} available` : pt.outOfStock}
                    </span>
                    <button
                      type="button"
                      disabled={availableCount <= 0}
                      onClick={() =>
                        product.trackingType === 'imei'
                          ? setImeiPickerProduct(product)
                          : handleAddAccessory(product)
                      }
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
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
        </div>

        {/* Right: Receipt & Checkout */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 lg:self-start">
          <h2 className="font-display text-base font-semibold text-slate-900">{pt.cartTitle}</h2>

          {cart.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{pt.emptyCart}</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {cart.map((item, idx) => (
                <div key={`${item.productId}-${item.imeiUnitId ?? idx}`} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{item.productName}</p>
                    {item.imei1 ? (
                      <p className="font-mono text-[11px] text-slate-500">
                        IMEI 1: {item.imei1}
                        {item.imei2 ? ` / SIM 2: ${item.imei2}` : ''}
                      </p>
                    ) : (
                      <p className="font-mono text-xs text-slate-500">
                        {item.quantity} × {formatETB(item.unitPrice, language)}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatETB(item.unitPrice * item.quantity, language)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCartItem(idx)}
                      aria-label="Remove line item"
                      className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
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
                  <option value="cash">Cash (ETB)</option>
                  <option value="telebirr">Telebirr</option>
                  <option value="cbe_transfer">CBE Bank Transfer</option>
                  <option value="credit">Credit / Partial</option>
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
                  <span>Added to Customer Debt</span>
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
        subtitle="Select an in-stock IMEI unit to bind to this sale."
      >
        {imeiPickerProduct && (
          <div className="divide-y divide-slate-100">
            {availableImeisForProduct(imeiPickerProduct.id).map((unit) => (
              <div key={unit.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="font-mono text-sm font-semibold text-slate-900">IMEI 1: {unit.imei1}</p>
                  <p className="font-mono text-xs text-slate-500">
                    {unit.imei2 ? `IMEI 2: ${unit.imei2}` : 'Single-SIM'} · {unit.condition.replace('_', ' ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handlePickImei(imeiPickerProduct, unit)}
                  className="min-h-[36px] rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Select Unit
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
};
