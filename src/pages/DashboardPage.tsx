import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Plus, ShoppingCart } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getPaymentMethodLabel, translations } from '../i18n/translations';
import type { Sale } from '../types/shop';
import {
  formatCompactETB,
  formatCustomerName,
  formatDateShort,
  formatETB,
  formatWeekdayShort,
  isSameDay,
} from '../utils/formatters';
import { MetricCard } from '../components/ui/MetricCard';
import { PageHeader } from '../components/ui/PageHeader';
import { ReceiptModal } from '../components/ui/ReceiptModal';

export const DashboardPage: React.FC = () => {
  const {
    language,
    activeBranchId,
    branches,
    products,
    imeiUnits,
    sales,
    customers,
    getProductStock,
    setCurrentPage,
    persistenceMode,
    setupStarterCatalog,
  } = useShopStore();

  const t = translations[language];
  const d = t.dashboard;
  const isAm = language === 'am';
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);

  const visibleProducts = useMemo(
    () => products.filter((p) => activeBranchId === 'all' || p.branchId === activeBranchId),
    [products, activeBranchId]
  );

  const visibleSales = useMemo(
    () => sales.filter((s) => activeBranchId === 'all' || s.branchId === activeBranchId),
    [sales, activeBranchId]
  );

  const visibleCustomers = useMemo(
    () => customers.filter((c) => activeBranchId === 'all' || c.branchId === activeBranchId),
    [customers, activeBranchId]
  );

  const metrics = useMemo(() => {
    const today = new Date();
    const todaysSalesList = visibleSales.filter((s) => isSameDay(s.date, today));
    const todaysSalesTotal = todaysSalesList.reduce((sum, s) => sum + s.total, 0);

    const todaysProfitTotal = todaysSalesList.reduce((sum, s) => {
      const itemsProfit = s.items.reduce(
        (itemSum, item) => itemSum + (item.unitPrice - item.costPrice) * item.quantity,
        0
      );
      return sum + (itemsProfit - s.discount);
    }, 0);

    const imeiInventoryValue = imeiUnits
      .filter(
        (u) =>
          u.status === 'in_stock' &&
          (activeBranchId === 'all' || u.branchId === activeBranchId)
      )
      .reduce((sum, u) => sum + u.costPrice, 0);

    const accessoryInventoryValue = visibleProducts
      .filter((p) => p.trackingType === 'quantity')
      .reduce((sum, p) => sum + p.stockQuantity * p.purchasePrice, 0);

    const lowStockItems = visibleProducts
      .map((p) => ({ product: p, stock: getProductStock(p.id) }))
      .filter(({ product, stock }) => stock <= product.lowStockThreshold);

    const outstandingDebts = visibleCustomers.reduce((sum, c) => sum + c.outstandingDebt, 0);

    return {
      totalProducts: visibleProducts.length,
      todaysSalesTotal,
      todaysSalesCount: todaysSalesList.length,
      todaysProfitTotal,
      inventoryValue: imeiInventoryValue + accessoryInventoryValue,
      lowStockItems,
      outstandingDebts,
      debtorCount: visibleCustomers.filter((c) => c.outstandingDebt > 0).length,
    };
  }, [visibleProducts, visibleSales, visibleCustomers, imeiUnits, activeBranchId, getProductStock]);

  // Compute real 7-day sales & profit series directly from visibleSales
  const chartData = useMemo(() => {
    const days: { label: string; sales: number; profit: number }[] = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - i);
      const daySales = visibleSales.filter((s) => isSameDay(s.date, dt));
      const revenue = daySales.reduce((sum, s) => sum + s.total, 0);
      const profit = daySales.reduce((sum, s) => {
        const gross = s.items.reduce(
          (acc, item) => acc + (item.unitPrice - item.costPrice) * item.quantity,
          0
        );
        return sum + Math.max(0, gross - s.discount);
      }, 0);
      const label = formatWeekdayShort(dt, language);
      days.push({ label, sales: revenue, profit });
    }
    const maxVal = Math.max(1, ...days.map((day) => day.sales));
    return { days, maxVal };
  }, [visibleSales, language]);

  const activeBranchName =
    activeBranchId === 'all'
      ? t.allBranches
      : branches.find((b) => b.id === activeBranchId)?.name ?? t.allBranches;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        meta={persistenceMode === 'demo' ? `${activeBranchName} · ${t.demoRecordBadge}` : activeBranchName}
        title={t.pages.dashboard}
        subtitle={d.subtitle}
        action={
          <div className="grid w-full grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setCurrentPage('products')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 sm:min-h-[40px] sm:gap-2 sm:px-4"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="truncate">{d.registerProductAction}</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('pos')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 sm:min-h-[40px] sm:gap-2 sm:px-4"
            >
              <ShoppingCart className="h-4 w-4 shrink-0" />
              <span className="truncate">{d.quickPosAction}</span>
            </button>
          </div>
        }
      />

      {persistenceMode === 'firebase' && branches.length === 0 && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-blue-200 bg-blue-50/70 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">
              {language === 'am' ? 'ሱቅዎን ያስጀምሩ' : 'Initialize Your Shop Workspace'}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              {language === 'am'
                ? 'ዋና ቅርንጫፍ፣ የስማርትፎን እና የተጨማሪ ዕቃ ምድቦችን እንዲሁም ዋና ብራንዶችን በአንድ ጠቅታ ይፍጠሩ።'
                : 'Create your Main Storefront branch, Smartphone/Accessory categories, and starter brands in one click.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void setupStarterCatalog()}
            className="min-h-[40px] shrink-0 rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            {language === 'am' ? 'መነሻ ውቅር ፍጠር' : 'Create Starter Setup'}
          </button>
        </div>
      )}

      {/* Primary KPI Strip */}
      <section aria-label="Key business metrics" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
        <MetricCard
          label={d.totalProducts}
          value={String(metrics.totalProducts)}
          caption={d.calculatedFromDemo}
          onClick={() => setCurrentPage('products')}
        />
        <MetricCard
          label={d.todaysSales}
          value={formatETB(metrics.todaysSalesTotal, language)}
          caption={`${metrics.todaysSalesCount} ${t.common.totalCount} · ${d.calculatedFromDemo}`}
          tone="positive"
          onClick={() => setCurrentPage('pos')}
        />
        <MetricCard
          label={d.todaysProfit}
          value={formatETB(metrics.todaysProfitTotal, language)}
          caption={d.calculatedFromDemo}
          tone="positive"
          onClick={() => setCurrentPage('finance')}
        />
        <MetricCard
          label={d.inventoryValue}
          value={formatETB(metrics.inventoryValue, language)}
          caption={d.calculatedFromDemo}
          onClick={() => setCurrentPage('inventory')}
        />
        <MetricCard
          label={d.lowStockAlerts}
          value={String(metrics.lowStockItems.length)}
          caption={
            metrics.lowStockItems.length > 0
              ? `${metrics.lowStockItems.length} ${isAm ? 'ምርቶች' : 'items low'}`
              : d.noLowStock
          }
          tone={metrics.lowStockItems.length > 0 ? 'warning' : 'positive'}
          onClick={() => setCurrentPage('inventory')}
        />
        <MetricCard
          label={d.outstandingDebts}
          value={formatETB(metrics.outstandingDebts, language)}
          caption={`${metrics.debtorCount} ${t.pages.customers.toLowerCase()} · ${d.calculatedFromDemo}`}
          tone={metrics.outstandingDebts > 0 ? 'danger' : 'default'}
          onClick={() => setCurrentPage('credit')}
        />
      </section>

      {/* Chart & Low Stock Split */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        {/* 7-Day Sales & Profit Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-8">
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {d.salesChartTitle}
              </h2>
              <p className="text-xs text-slate-500">{d.salesChartSubtitle}</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0F172A]" />
                {t.pages.pos}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
                {d.todaysProfit}
              </span>
            </div>
          </div>

          <div className="grid h-56 grid-cols-7 items-end gap-2 border-b border-slate-200 pb-3 pt-4 sm:gap-4">
            {chartData.days.map((day) => {
              const salesHeight = Math.max(day.sales > 0 ? 10 : 2, Math.round((day.sales / chartData.maxVal) * 100));
              const profitHeight = Math.max(day.profit > 0 ? 6 : 0, Math.round((day.profit / chartData.maxVal) * 100));
              return (
                <div key={day.label} className="group flex h-full flex-col items-center justify-end gap-1.5">
                  <div className="flex h-full w-full items-end justify-center gap-1">
                    <div
                      title={`${day.label} ${isAm ? 'ሽያጭ' : 'Sales'}: ${formatCompactETB(day.sales, language)}`}
                      style={{ height: `${salesHeight}%` }}
                      className="w-3.5 rounded-t bg-[#0F172A] transition-opacity group-hover:opacity-85 sm:w-5"
                    />
                    <div
                      title={`${day.label} ${isAm ? 'ትርፍ' : 'Profit'}: ${formatCompactETB(day.profit, language)}`}
                      style={{ height: `${profitHeight}%` }}
                      className="w-2.5 rounded-t bg-blue-600 transition-opacity group-hover:opacity-85 sm:w-3.5"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-2 text-center sm:gap-4">
            {chartData.days.map((day) => (
              <div key={day.label}>
                <p className="text-xs font-medium text-slate-700">{day.label}</p>
                <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500 tabular-nums">
                  {day.sales > 0 ? formatCompactETB(day.sales, language) : '—'}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-4">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {d.lowStockAlerts}
            </h2>
            <button
              type="button"
              onClick={() => setCurrentPage('inventory')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
            >
              {d.viewAll}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.lowStockItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">{d.noLowStock}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.lowStockItems.slice(0, 5).map(({ product, stock }) => (
                <div key={product.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{product.name}</p>
                    <p className="text-xs text-slate-500">
                      {product.sku} · {d.threshold}: {product.lowStockThreshold}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-xs font-semibold text-amber-700 tabular-nums">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>{stock}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Recent Transactions */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-900">
              {d.recentTransactions}
            </h2>
            <p className="text-xs text-slate-500">{d.calculatedFromDemo}</p>
          </div>
          <button
            type="button"
            onClick={() => setCurrentPage('reports')}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
          >
            {d.viewAll}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {visibleSales.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500">
            {isAm ? 'እስካሁን የተመዘገበ ሽያጭ የለም።' : 'No sales recorded yet.'}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {visibleSales.slice(0, 6).map((sale) => (
                <button
                  key={sale.id}
                  type="button"
                  onClick={() => setReceiptSale(sale)}
                  className="block w-full space-y-1.5 px-4 py-3 text-left transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {formatCustomerName(sale.customerName, language)}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {sale.invoiceNumber} · {formatDateShort(sale.date, language)}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatETB(sale.total, language)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-600">
                    {getPaymentMethodLabel(sale.paymentMethod, language)}
                    {sale.debtAmount > 0 && (
                      <span className="font-medium text-amber-700">
                        {' '}
                        · {formatETB(sale.debtAmount, language)} {isAm ? 'ቀሪ' : 'due'}
                      </span>
                    )}
                  </p>
                </button>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'ደረሰኝ' : 'Invoice'}</th>
                    <th className="px-5 py-3">{t.pages.customers}</th>
                    <th className="px-5 py-3">{t.common.date}</th>
                    <th className="px-5 py-3">{t.pos.paymentMethod}</th>
                    <th className="px-5 py-3 text-right">{t.common.amount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleSales.slice(0, 6).map((sale) => (
                    <tr
                      key={sale.id}
                      onClick={() => setReceiptSale(sale)}
                      className="cursor-pointer hover:bg-slate-50/70"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-medium text-blue-700 underline-offset-2 hover:underline whitespace-nowrap">
                        {sale.invoiceNumber}
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {formatCustomerName(sale.customerName, language)}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateShort(sale.date, language)}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {getPaymentMethodLabel(sale.paymentMethod, language)}
                        {sale.debtAmount > 0 && (
                          <span className="text-amber-700">
                            {' '}
                            · {formatETB(sale.debtAmount, language)} {isAm ? 'ቀሪ' : 'due'}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatETB(sale.total, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <ReceiptModal
        receipt={receiptSale ? { kind: 'sale', sale: receiptSale } : null}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
};
