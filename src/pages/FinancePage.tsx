import React, { useMemo } from 'react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';

export const FinancePage: React.FC = () => {
  const {
    language,
    persistenceMode,
    products,
    imeiUnits,
    sales,
    expenses,
    purchases,
    creditPayments,
    customers,
    activeBranchId,
    getProductStock,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';

  const summary = useMemo(() => {
    const branchSales = sales.filter((s) => activeBranchId === 'all' || s.branchId === activeBranchId);
    const branchExpenses = expenses.filter(
      (e) => activeBranchId === 'all' || e.branchId === activeBranchId
    );
    const branchPurchases = purchases.filter(
      (p) => activeBranchId === 'all' || p.branchId === activeBranchId
    );
    const branchCreditPayments = creditPayments.filter(
      (cp) => activeBranchId === 'all' || cp.branchId === activeBranchId
    );
    const branchCustomers = customers.filter(
      (c) => activeBranchId === 'all' || c.branchId === activeBranchId
    );
    const branchProducts = products.filter(
      (p) => activeBranchId === 'all' || p.branchId === activeBranchId
    );

    const grossRevenue = branchSales.reduce((sum, s) => sum + s.total, 0);
    const posCashCollected = branchSales.reduce((sum, s) => sum + s.paidAmount, 0);
    const creditCollected = branchCreditPayments.reduce((sum, cp) => sum + cp.amount, 0);
    const totalCashCollected = posCashCollected + creditCollected;
    const outstandingReceivables = branchCustomers.reduce((sum, c) => sum + c.outstandingDebt, 0);

    const cogs = branchSales.reduce(
      (sum, s) => sum + s.items.reduce((acc, item) => acc + item.costPrice * item.quantity, 0),
      0
    );
    const grossProfit = grossRevenue - cogs;
    const totalExpenses = branchExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netOperating = grossProfit - totalExpenses;
    const purchaseTotal = branchPurchases.reduce((sum, p) => sum + p.totalCost, 0);

    // Real stock valuation & expected profit from registered products & IMEIs
    const productRows = branchProducts.map((product) => {
      const stock = getProductStock(product.id);
      const costValue =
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
      const retailValue = stock * product.sellingPrice;
      const unitProfit = product.sellingPrice - product.purchasePrice;
      const expectedProfit = retailValue - costValue;
      return {
        product,
        stock,
        costValue,
        retailValue,
        unitProfit,
        expectedProfit,
      };
    });

    const totalStockCost = productRows.reduce((sum, r) => sum + r.costValue, 0);
    const totalStockRetail = productRows.reduce((sum, r) => sum + r.retailValue, 0);
    const totalExpectedStockProfit = totalStockRetail - totalStockCost;
    const totalStockUnits = productRows.reduce((sum, r) => sum + r.stock, 0);

    const byMethod = {
      cash: 0,
      telebirr: 0,
      cbe_transfer: 0,
      credit: 0,
    };
    for (const s of branchSales) {
      byMethod[s.paymentMethod] += s.total;
    }

    return {
      grossRevenue,
      posCashCollected,
      creditCollected,
      totalCashCollected,
      outstandingReceivables,
      cogs,
      grossProfit,
      totalExpenses,
      netOperating,
      purchaseTotal,
      byMethod,
      productRows,
      totalStockCost,
      totalStockRetail,
      totalExpectedStockProfit,
      totalStockUnits,
    };
  }, [
    products,
    imeiUnits,
    sales,
    expenses,
    purchases,
    creditPayments,
    customers,
    activeBranchId,
    getProductStock,
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${t.dashboard.calculatedFromDemo} · ${t.demoRecordBadge} · ETB`
            : `${t.dashboard.calculatedFromDemo} · ETB`
        }
        title={t.pages.finance}
        subtitle={
          isAm
            ? 'የተመዘገቡ ምርቶች ክምችት ዋጋ፣ የሚጠበቅ ትርፍ፣ ሽያጭ፣ ግዥ እና የስራ ማስኬጃ ወጪዎች።'
            : 'Realized sales profit, registered inventory valuation, expected stock profit, and operating expenses.'
        }
      />

      {/* Realized Sales & Operating Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={isAm ? 'ጠቅላላ የሽያጭ ገቢ' : 'Gross Sales Revenue'}
          value={formatETB(summary.grossRevenue, language)}
        />
        <MetricCard
          label={isAm ? 'ከሽያጭ የተገኘ ትርፍ' : 'Gross Profit (Sales - COGS)'}
          value={formatETB(summary.grossProfit, language)}
          tone="positive"
        />
        <MetricCard
          label={isAm ? 'የስራ ማስኬጃ ወጪ' : 'Operating Expenses'}
          value={formatETB(summary.totalExpenses, language)}
          tone="warning"
        />
        <MetricCard
          label={isAm ? 'የተጣራ ሚዛን' : 'Net Operating Balance'}
          value={formatETB(summary.netOperating, language)}
          tone={summary.netOperating >= 0 ? 'positive' : 'danger'}
        />
      </div>

      {/* Registered Inventory & Expected Profit Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={isAm ? 'የተመዘገበ ክምችት ግዥ ዋጋ' : 'Registered Stock Cost'}
          value={formatETB(summary.totalStockCost, language)}
          caption={`${summary.totalStockUnits} ${isAm ? 'ፍሬ ክምችት ውስጥ' : 'units in stock'}`}
        />
        <MetricCard
          label={isAm ? 'የክምችት ሽያጭ ዋጋ' : 'Stock Retail Value'}
          value={formatETB(summary.totalStockRetail, language)}
        />
        <MetricCard
          label={isAm ? 'ከክምችቱ የሚጠበቅ ትርፍ' : 'Expected Stock Profit'}
          value={formatETB(summary.totalExpectedStockProfit, language)}
          tone={summary.totalExpectedStockProfit >= 0 ? 'positive' : 'danger'}
        />
        <MetricCard
          label={isAm ? 'ጠቅላላ የተሰበሰበ ገንዘብ' : 'Total Cash Collected'}
          value={formatETB(summary.totalCashCollected, language)}
          caption={
            isAm
              ? `ቀሪ የደንበኛ ዕዳ: ${formatETB(summary.outstandingReceivables, language)}`
              : `Receivables: ${formatETB(summary.outstandingReceivables, language)}`
          }
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'ሽያጭ በክፍያ ዘዴ' : 'Sales by Payment Channel'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t.dashboard.calculatedFromDemo}</p>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              { label: isAm ? 'ጥሬ ገንዘብ (Cash)' : 'Cash (ETB)', value: summary.byMethod.cash },
              { label: 'Telebirr Mobile Money', value: summary.byMethod.telebirr },
              { label: isAm ? 'CBE የባንክ ዝውውር' : 'CBE Bank Transfer', value: summary.byMethod.cbe_transfer },
              { label: isAm ? 'የብድር ሽያጭ' : 'Credit / Installment Sales', value: summary.byMethod.credit },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between py-3">
                <span className="text-slate-700">{row.label}</span>
                <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {formatETB(row.value, language)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'የፋይናንስ ማጠቃለያ' : 'Ledger Summary'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t.dashboard.calculatedFromDemo}</p>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              { label: isAm ? 'POS ላይ የተከፈለ ገንዘብ' : 'Cash Collected at POS', value: summary.posCashCollected },
              { label: isAm ? 'ከብድር ክፍያ የተሰበሰበ' : 'Credit Settlements Collected', value: summary.creditCollected },
              { label: isAm ? 'የተሸጡ ዕቃዎች ግዥ ዋጋ (COGS)' : 'Cost of Goods Sold (COGS)', value: summary.cogs },
              { label: isAm ? 'የተመዘገቡ ግዥዎች' : 'Recorded Purchase Orders', value: summary.purchaseTotal },
              { label: isAm ? 'የስራ ማስኬጃ ወጪዎች' : 'Operating Expenses', value: summary.totalExpenses },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between py-3">
                <span className="text-slate-700">{row.label}</span>
                <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {formatETB(row.value, language)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Product Cost, Retail Valuation & Expected Profit Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'የተመዘገቡ ምርቶች ፋይናንስ እና ትርፍ' : 'Registered Products Valuation & Profit'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {isAm
              ? 'በምርቶች ዝርዝር የተመዘገቡ ዕቃዎች የግዥ ወጪ፣ የሽያጭ ዋጋ እና የሚጠበቅ ትርፍ።'
              : 'Stock cost, retail valuation, unit profit, and expected stock profit from registered products.'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{t.products.productName}</th>
                <th className="px-4 py-3 text-right">{t.products.stock}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'ትርፍ / ፍሬ' : 'Unit Profit'}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'የክምችት ግዥ ዋጋ' : 'Stock Cost'}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'የክምችት ሽያጭ ዋጋ' : 'Retail Value'}</th>
                <th className="px-5 py-3 text-right">{isAm ? 'የሚጠበቅ ትርፍ' : 'Expected Profit'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.productRows.map((row) => (
                <tr key={row.product.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{row.product.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{row.product.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                    {row.stock}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                    <span className={row.unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                      {row.unitProfit >= 0 ? '+' : ''}
                      {formatETB(row.unitProfit, language)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatETB(row.costValue, language)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-900 tabular-nums whitespace-nowrap">
                    {formatETB(row.retailValue, language)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                    <span className={row.expectedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}>
                      {row.expectedProfit >= 0 ? '+' : ''}
                      {formatETB(row.expectedProfit, language)}
                    </span>
                  </td>
                </tr>
              ))}
              {summary.productRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-slate-500">
                    {isAm
                      ? 'ምንም የተመዘገበ ምርት የለም። በ"ምርቶች" ገጽ ምርት ሲመዝግቡ እዚህ ይታያል።'
                      : 'No products registered yet. Registered products and their profit appear here automatically.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
