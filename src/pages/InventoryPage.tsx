import React, { useMemo, useState } from 'react';
import { AlertTriangle, Smartphone } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';
import { ProductImage } from '../components/ui/ProductImage';

export const InventoryPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    products,
    imeiUnits,
    branches,
    activeBranchId,
    getProductStock,
    setCurrentPage,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const visibleProducts = useMemo(
    () => products.filter((p) => activeBranchId === 'all' || p.branchId === activeBranchId),
    [products, activeBranchId]
  );

  const rows = useMemo(() => {
    return visibleProducts
      .map((product) => {
        const stock = getProductStock(product.id);
        const unitValue =
          product.trackingType === 'imei'
            ? imeiUnits
                .filter(
                  (u) =>
                    u.productId === product.id &&
                    u.status === 'in_stock' &&
                    (activeBranchId === 'all' || u.branchId === activeBranchId)
                )
                .reduce((sum, u) => sum + u.costPrice, 0)
            : stock * product.purchasePrice;
        return { product, stock, unitValue, isLow: stock <= product.lowStockThreshold };
      })
      .filter((r) => (!lowStockOnly ? true : r.isLow));
  }, [visibleProducts, imeiUnits, activeBranchId, getProductStock, lowStockOnly]);

  const totalUnits = rows.reduce((s, r) => s + r.stock, 0);
  const totalValue = rows.reduce((s, r) => s + r.unitValue, 0);
  const lowCount = rows.filter((r) => r.isLow).length;

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${rows.length} ${isAm ? 'ምርቶች' : 'SKUs'} · ${t.demoRecordBadge}`
            : `${rows.length} ${isAm ? 'ምርቶች' : 'SKUs'}`
        }
        title={t.pages.inventory}
        subtitle={
          isAm
            ? 'በ IMEI የሚቆጠሩ ስልኮችን እና በብዛት የሚቆጠሩ ተጨማሪ ዕቃዎችን የሚያሳይ ቀጥታ የክምችት ቆጠራ።'
            : 'Real-time stock count combining IMEI-tracked handsets and quantity-tracked accessories.'
        }
        action={
          <button
            type="button"
            onClick={() => setCurrentPage('imei')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Smartphone className="h-4 w-4" />
            {t.pages.imei}
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <MetricCard
          label={isAm ? 'ጠቅላላ ያሉ ፍሬዎች' : 'Total Units Available'}
          value={String(totalUnits)}
        />
        <MetricCard label={t.dashboard.inventoryValue} value={formatETB(totalValue, language)} />
        <div className="col-span-2 sm:col-span-1">
          <MetricCard
            label={t.dashboard.lowStockAlerts}
            value={String(lowCount)}
            tone={lowCount > 0 ? 'warning' : 'positive'}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          {isAm ? 'ዝቅተኛ ክምችት ያላቸውን ብቻ አሳይ' : 'Show low stock items only'}
        </label>
        <span className="text-xs text-slate-500">
          {isAm
            ? 'የስማርትፎን ክምችት = ክምችት ውስጥ ያሉ የ IMEI ቁጥሮች ብዛት'
            : 'Smartphone stock = count of in-stock IMEI units'}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">
            {isAm ? 'የሚታይ የክምችት ዕቃ የለም።' : 'No inventory items match this filter.'}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {rows.map(({ product, stock, unitValue, isLow }) => {
                const branchName = branches.find((b) => b.id === product.branchId)?.code ?? '-';
                return (
                  <div key={product.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <ProductImage src={product.imageUrl} alt={product.name} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900">{product.name}</p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {product.sku} · {branchName}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                          isLow ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        {isLow && <AlertTriangle className="h-3.5 w-3.5" />}
                        {stock}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>
                        {product.trackingType === 'imei'
                          ? isAm
                            ? 'IMEI ፍሬዎች'
                            : 'IMEI Units'
                          : isAm
                          ? 'በብዛት'
                          : 'Quantity'}{' '}
                        · {isAm ? 'ገደብ' : 'Min'}: {product.lowStockThreshold}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatETB(unitValue, language)}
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
                <th className="px-5 py-3">{isAm ? 'ምርት' : 'Product'}</th>
                <th className="px-4 py-3">{t.common.branch}</th>
                <th className="px-4 py-3">{isAm ? 'ዘዴ' : 'Mode'}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'ያለ ብዛት' : 'Available'}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'ዝቅተኛ ገደብ' : 'Min Alert'}</th>
                <th className="px-5 py-3 text-right">{isAm ? 'የግዥ ዋጋ ግምት' : 'Cost Valuation'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ product, stock, unitValue, isLow }) => {
                const branchName = branches.find((b) => b.id === product.branchId)?.code ?? '-';
                return (
                  <tr key={product.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <ProductImage src={product.imageUrl} alt={product.name} />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{product.name}</p>
                          <p className="font-mono text-xs text-slate-500">{product.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600">{branchName}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {product.trackingType === 'imei'
                        ? isAm
                          ? 'IMEI ፍሬዎች'
                          : 'IMEI Units'
                        : isAm
                        ? 'በብዛት'
                        : 'Quantity'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                      <span className={`inline-flex items-center gap-1 ${isLow ? 'text-amber-700' : 'text-slate-900'}`}>
                        {isLow && <AlertTriangle className="h-3.5 w-3.5" />}
                        {stock}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {product.lowStockThreshold}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatETB(unitValue, language)}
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
    </div>
  );
};
