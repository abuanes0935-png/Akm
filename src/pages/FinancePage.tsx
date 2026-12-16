import React, { useMemo, useState } from 'react';
import { useShopStore } from '../context/ShopStoreContext';
import { getExpenseCategoryLabel, translations } from '../i18n/translations';
import { formatETB, isSameDay } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';

type DateRangeKey = 'today' | '7d' | '30d' | 'all';

function isWithinRange(isoDate: string, range: DateRangeKey, now: Date): boolean {
  if (range === 'all') return true;
  if (range === 'today') return isSameDay(isoDate, now);
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return false;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const daysBack = range === '7d' ? 6 : 29;
  const cutoff = startOfToday - daysBack * 24 * 60 * 60 * 1000;
  return dt.getTime() >= cutoff;
}

export const FinancePage: React.FC = () => {
  const {
    language,
    persistenceMode,
    products,
    imeiUnits,
    sales,
    expenses,
    purchases,
    suppliers,
    creditPayments,
    customers,
    activeBranchId,
    getProductStock,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';

  const [range, setRange] = useState<DateRangeKey>('all');

  const rangeOptions: { key: DateRangeKey; label: string }[] = [
    { key: 'today', label: isAm ? 'ዛሬ' : 'Today' },
    { key: '7d', label: isAm ? '7 ቀን' : '7 Days' },
    { key: '30d', label: isAm ? '30 ቀን' : '30 Days' },
    { key: 'all', label: isAm ? 'ሁሉም ጊዜ' : 'All Time' },
  ];

  const activeRangeLabel = rangeOptions.find((r) => r.key === range)?.label ?? '';

  const summary = useMemo(() => {
    const now = new Date();
    const matchesBranch = (branchId: string) =>
      activeBranchId === 'all' || branchId === activeBranchId;

    // Period-filtered financial records
    const branchSales = sales.filter(
      (s) => matchesBranch(s.branchId) && isWithinRange(s.date, range, now)
    );
    const branchExpenses = expenses.filter(
      (e) => matchesBranch(e.branchId) && isWithinRange(e.date, range, now)
    );
    const branchPurchases = purchases.filter(
      (p) => matchesBranch(p.branchId) && isWithinRange(p.date, range, now)
    );
    const branchCreditPayments = creditPayments.filter(
      (cp) => matchesBranch(cp.branchId) && isWithinRange(cp.date, range, now)
    );

    // Current snapshot records (not filtered by date range)
    const branchCustomers = customers.filter((c) => matchesBranch(c.branchId));
    const branchProducts = products.filter((p) => matchesBranch(p.branchId));

    const grossRevenue = branchSales.reduce((sum, s) => sum + s.total, 0);
    const totalDiscounts = branchSales.reduce((sum, s) => sum + s.discount, 0);
    const posCashCollected = branchSales.reduce((sum, s) => sum + s.paidAmount, 0);
    const creditCollected = branchCreditPayments.reduce((sum, cp) => sum + cp.amount, 0);
    const totalCashCollected = posCashCollected + creditCollected;

    const cogs = branchSales.reduce(
      (sum, s) => sum + s.items.reduce((acc, item) => acc + item.costPrice * item.quantity, 0),
      0
    );
    const grossProfit = grossRevenue - cogs;
    const grossMarginPct = grossRevenue > 0 ? Math.round((grossProfit / grossRevenue) * 100) : 0;
    const totalExpenses = branchExpenses.reduce((sum, e) => sum + e.amount, 0);
    const netOperating = grossProfit - totalExpenses;

    const paidPurchases = branchPurchases
      .filter((p) => p.paymentStatus === 'paid')
      .reduce((sum, p) => sum + p.totalCost, 0);
    const partialPurchases = branchPurchases
      .filter((p) => p.paymentStatus === 'partial')
      .reduce((sum, p) => sum + p.totalCost, 0);
    const unpaidPurchases = branchPurchases
      .filter((p) => p.paymentStatus === 'unpaid')
      .reduce((sum, p) => sum + p.totalCost, 0);
    const purchaseTotal = paidPurchases + partialPurchases + unpaidPurchases;

    // Actual cash flow excludes unpaid supplier orders and uncollected customer credit
    const netCashFlow = totalCashCollected - paidPurchases - totalExpenses;

    // Current snapshot balances
    const outstandingReceivables = branchCustomers.reduce((sum, c) => sum + c.outstandingDebt, 0);
    const debtorCount = branchCustomers.filter((c) => c.outstandingDebt > 0).length;
    const supplierPayables = suppliers.reduce((sum, s) => sum + s.balancePayable, 0);
    const payableSupplierCount = suppliers.filter((s) => s.balancePayable > 0).length;

    // 1. Invoiced sales by payment channel (total invoice value)
    const invoicedByMethod = {
      cash: 0,
      telebirr: 0,
      cbe_transfer: 0,
      credit: 0,
    };
    // 2. Actual cash collected by channel (POS paidAmount + credit settlements)
    const collectedByMethod = {
      cash: 0,
      telebirr: 0,
      cbe_transfer: 0,
      creditDeposit: 0,
    };

    for (const s of branchSales) {
      invoicedByMethod[s.paymentMethod] += s.total;
      if (s.paymentMethod === 'credit') {
        collectedByMethod.creditDeposit += s.paidAmount;
      } else {
        collectedByMethod[s.paymentMethod] += s.paidAmount;
      }
    }
    for (const cp of branchCreditPayments) {
      collectedByMethod[cp.method] += cp.amount;
    }

    // Expenses grouped by category
    const expenseMap = new Map<string, number>();
    for (const e of branchExpenses) {
      expenseMap.set(e.category, (expenseMap.get(e.category) ?? 0) + e.amount);
    }
    const expensesByCategory = Array.from(expenseMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        pct: totalExpenses > 0 ? Math.round((amount / totalExpenses) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Real stock valuation & expected profit (current snapshot)
    const productRows = branchProducts
      .map((product) => {
        const stock = getProductStock(product.id);
        const costValue =
          product.trackingType === 'imei'
            ? imeiUnits
                .filter(
                  (u) =>
                    u.productId === product.id &&
                    u.status === 'in_stock' &&
                    matchesBranch(u.branchId)
                )
                .reduce((sum, u) => sum + u.costPrice, 0)
            : stock * product.purchasePrice;
        const retailValue = stock * product.sellingPrice;
        const unitProfit = product.sellingPrice - product.purchasePrice;
        const expectedProfit = retailValue - costValue;
        const marginPct =
          product.sellingPrice > 0 ? Math.round((unitProfit / product.sellingPrice) * 100) : 0;
        return {
          product,
          stock,
          costValue,
          retailValue,
          unitProfit,
          expectedProfit,
          marginPct,
        };
      })
      .sort((a, b) => b.expectedProfit - a.expectedProfit);

    const totalStockCost = productRows.reduce((sum, r) => sum + r.costValue, 0);
    const totalStockRetail = productRows.reduce((sum, r) => sum + r.retailValue, 0);
    const totalExpectedStockProfit = totalStockRetail - totalStockCost;
    const totalStockUnits = productRows.reduce((sum, r) => sum + r.stock, 0);

    return {
      salesCount: branchSales.length,
      grossRevenue,
      totalDiscounts,
      posCashCollected,
      creditCollected,
      totalCashCollected,
      cogs,
      grossProfit,
      grossMarginPct,
      totalExpenses,
      netOperating,
      paidPurchases,
      partialPurchases,
      unpaidPurchases,
      purchaseTotal,
      netCashFlow,
      outstandingReceivables,
      debtorCount,
      supplierPayables,
      payableSupplierCount,
      invoicedByMethod,
      collectedByMethod,
      expensesByCategory,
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
    suppliers,
    creditPayments,
    customers,
    activeBranchId,
    getProductStock,
    range,
  ]);

  const collectedTotalCheck =
    summary.collectedByMethod.cash +
    summary.collectedByMethod.telebirr +
    summary.collectedByMethod.cbe_transfer +
    summary.collectedByMethod.creditDeposit;

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${activeRangeLabel} · ${t.demoRecordBadge} · ${isAm ? 'ብር' : 'ETB'}`
            : `${activeRangeLabel} · ${isAm ? 'ብር' : 'ETB'}`
        }
        title={t.pages.finance}
        subtitle={
          isAm
            ? 'የሽያጭ ትርፍ፣ ትክክለኛ የገንዘብ ፍሰት (POS + ብድር ክፍያ)፣ የአቅራቢ ዕዳ እና የክምችት ዋጋ ግምት።'
            : 'Realized profit, actual cash flow (POS + credit repayments), supplier payables, and live stock valuation.'
        }
        action={
          <div
            className="grid w-full grid-cols-4 rounded-lg border border-slate-200 bg-slate-100 p-1 sm:flex sm:w-auto"
            role="group"
            aria-label={isAm ? 'የጊዜ ክልል' : 'Date range'}
          >
            {rangeOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setRange(opt.key)}
                className={`min-h-[36px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 ${
                  range === opt.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      {/* Period Performance KPIs */}
      <section aria-label={isAm ? 'የሽያጭ እና ትርፍ ማጠቃለያ' : 'Period profit summary'}>
        <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {isAm ? `የጊዜው አፈጻጸም (${activeRangeLabel})` : `Period Performance (${activeRangeLabel})`}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <MetricCard
            label={isAm ? 'ጠቅላላ ሽያጭ' : 'Gross Revenue'}
            value={formatETB(summary.grossRevenue, language)}
            caption={`${summary.salesCount} ${isAm ? 'ደረሰኞች' : 'invoices'}`}
          />
          <MetricCard
            label={isAm ? 'ጠቅላላ ትርፍ' : 'Gross Profit'}
            value={formatETB(summary.grossProfit, language)}
            caption={`${summary.grossMarginPct}% ${isAm ? 'የትርፍ መጠን' : 'margin'}`}
            tone={summary.grossProfit >= 0 ? 'positive' : 'danger'}
          />
          <MetricCard
            label={isAm ? 'የስራ ወጪዎች' : 'Operating Expenses'}
            value={formatETB(summary.totalExpenses, language)}
            tone="warning"
          />
          <MetricCard
            label={isAm ? 'የተጣራ ትርፍ' : 'Net Operating Profit'}
            value={formatETB(summary.netOperating, language)}
            caption={isAm ? 'ትርፍ − ወጪ' : 'Gross profit − expenses'}
            tone={summary.netOperating >= 0 ? 'positive' : 'danger'}
          />
        </div>
      </section>

      {/* Cash Flow & Snapshot Balances */}
      <section aria-label={isAm ? 'የገንዘብ ፍሰት እና ዕዳዎች' : 'Cash flow and balances'}>
        <p className="mb-2.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {isAm ? 'የገንዘብ ፍሰት እና ቀሪ ሂሳቦች' : 'Cash Flow & Current Balances'}
        </p>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <MetricCard
            label={isAm ? 'የተሰበሰበ ገንዘብ' : 'Cash Collected'}
            value={formatETB(summary.totalCashCollected, language)}
            caption={
              isAm
                ? `POS + ${formatETB(summary.creditCollected, language)} ብድር`
                : `Includes ${formatETB(summary.creditCollected, language)} credit`
            }
          />
          <MetricCard
            label={isAm ? 'የተጣራ ገንዘብ ፍሰት' : 'Net Cash Flow'}
            value={formatETB(summary.netCashFlow, language)}
            caption={isAm ? 'ገቢ − የተከፈለ ግዥ − ወጪ' : 'Inflow − paid POs − exp.'}
            tone={summary.netCashFlow >= 0 ? 'positive' : 'danger'}
          />
          <MetricCard
            label={isAm ? 'የደንበኛ ዕዳ (ቀሪ)' : 'Receivables (Now)'}
            value={formatETB(summary.outstandingReceivables, language)}
            caption={`${summary.debtorCount} ${isAm ? 'ደንበኞች' : 'customers'}`}
            tone={summary.outstandingReceivables > 0 ? 'warning' : 'default'}
          />
          <MetricCard
            label={isAm ? 'የአቅራቢ ዕዳ (ቀሪ)' : 'Supplier Payables'}
            value={formatETB(summary.supplierPayables, language)}
            caption={`${summary.payableSupplierCount} ${isAm ? 'አቅራቢዎች · ሁሉም ቅርንጫፍ' : 'suppliers · all branches'}`}
            tone={summary.supplierPayables > 0 ? 'danger' : 'default'}
          />
        </div>
      </section>

      {/* Payment Channels: Actual Cash Collected vs Invoiced Sales */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAm ? 'በእጅ/በባንክ የተሰበሰበ ገንዘብ' : 'Actual Cash Collected by Channel'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isAm
                  ? 'POS ላይ የተከፈለ እና የደንበኛ ብድር ክፍያዎችን አንድ ላይ ያካትታል።'
                  : 'Combines POS payments received and customer credit settlements.'}
              </p>
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
              {formatETB(collectedTotalCheck, language)}
            </span>
          </div>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              { label: isAm ? 'ጥሬ ገንዘብ' : 'Cash (ETB)', value: summary.collectedByMethod.cash },
              { label: isAm ? 'ቴሌብር' : 'Telebirr', value: summary.collectedByMethod.telebirr },
              {
                label: isAm ? 'የንግድ ባንክ (CBE)' : 'CBE Bank Transfer',
                value: summary.collectedByMethod.cbe_transfer,
              },
              ...(summary.collectedByMethod.creditDeposit > 0
                ? [
                    {
                      label: isAm ? 'የብድር ሽያጭ ቅድመ ክፍያ' : 'Credit Sale Upfront Deposits',
                      value: summary.collectedByMethod.creditDeposit,
                    },
                  ]
                : []),
            ].map((row) => {
              const pct =
                collectedTotalCheck > 0 ? Math.round((row.value / collectedTotalCheck) * 100) : 0;
              return (
                <div key={row.label} className="space-y-1.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-700">
                      {row.label}{' '}
                      <span className="text-xs text-slate-400">({pct}%)</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatETB(row.value, language)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAm ? 'ጠቅላላ የደረሰኝ ሽያጭ በክፍያ ዘዴ' : 'Invoiced Sales by Payment Method'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isAm
                  ? 'ያልተከፈለ የብድር ሽያጭን ጨምሮ የደረሰኞች ጠቅላላ ዋጋ።'
                  : 'Total invoice value issued during the selected period, including credit.'}
              </p>
            </div>
            <span className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {formatETB(summary.grossRevenue, language)}
            </span>
          </div>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              { label: isAm ? 'ጥሬ ገንዘብ' : 'Cash (ETB)', value: summary.invoicedByMethod.cash },
              { label: isAm ? 'ቴሌብር' : 'Telebirr', value: summary.invoicedByMethod.telebirr },
              {
                label: isAm ? 'የንግድ ባንክ (CBE)' : 'CBE Bank Transfer',
                value: summary.invoicedByMethod.cbe_transfer,
              },
              {
                label: isAm ? 'የብድር / ከፊል ሽያጭ' : 'Credit / Partial Sales',
                value: summary.invoicedByMethod.credit,
              },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2 py-3">
                <span className="text-slate-700">{row.label}</span>
                <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                  {formatETB(row.value, language)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ledger Summary & Expense Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'የፋይናንስ እና ግዥ ማጠቃለያ' : 'Ledger & Purchase Summary'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{activeRangeLabel}</p>
          <div className="mt-4 divide-y divide-slate-100 text-sm">
            {[
              {
                label: isAm ? 'POS ላይ የተከፈለ ገንዘብ' : 'Collected at POS',
                value: summary.posCashCollected,
                cls: 'text-slate-900',
              },
              {
                label: isAm ? 'ከብድር ክፍያ የተሰበሰበ' : 'Credit Settlements Collected',
                value: summary.creditCollected,
                cls: 'text-emerald-700',
              },
              {
                label: isAm ? 'የተሰጠ ቅናሽ' : 'Discounts Granted',
                value: summary.totalDiscounts,
                cls: 'text-slate-600',
              },
              {
                label: isAm ? 'የተሸጡ ዕቃዎች ግዥ ዋጋ (COGS)' : 'Cost of Goods Sold (COGS)',
                value: summary.cogs,
                cls: 'text-slate-900',
              },
              {
                label: isAm ? 'የተከፈሉ ግዥዎች (Paid POs)' : 'Paid Purchases',
                value: summary.paidPurchases,
                cls: 'text-slate-900',
              },
              {
                label: isAm ? 'ያልተከፈሉ / ከፊል ግዥዎች' : 'Unpaid / Partial Purchases',
                value: summary.unpaidPurchases + summary.partialPurchases,
                cls:
                  summary.unpaidPurchases + summary.partialPurchases > 0
                    ? 'text-amber-700'
                    : 'text-slate-600',
              },
              {
                label: isAm ? 'ጠቅላላ የስራ ወጪዎች' : 'Operating Expenses',
                value: summary.totalExpenses,
                cls: 'text-slate-900',
              },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-xs text-slate-700 sm:text-sm">{row.label}</span>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${row.cls}`}
                >
                  {formatETB(row.value, language)}
                </span>
              </div>
            ))}
          </div>
          {summary.partialPurchases > 0 && (
            <p className="mt-3 text-[11px] text-amber-700">
              {isAm
                ? 'ማሳሰቢያ፡ በከፊል የተከፈሉ ግዥዎች የተከፈለውን መጠን ስለማይለዩ ከተጣራ የገንዘብ ፍሰት ውስጥ ሙሉ በሙሉ አልተቀነሱም።'
                : 'Note: Partial purchase orders do not store an exact paid split and are excluded from the Net Cash Flow deduction.'}
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAm ? 'ወጪዎች በምድብ' : 'Expenses by Category'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">{activeRangeLabel}</p>
            </div>
            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
              {formatETB(summary.totalExpenses, language)}
            </span>
          </div>

          {summary.expensesByCategory.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              {isAm
                ? 'በዚህ የጊዜ ክልል የተመዘገበ ወጪ የለም።'
                : 'No expenses recorded in this date range.'}
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              {summary.expensesByCategory.map((item) => (
                <div key={item.category} className="space-y-1.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-700">
                      {getExpenseCategoryLabel(item.category, language)}{' '}
                      <span className="text-xs text-slate-400">({item.pct}%)</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatETB(item.amount, language)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Registered Inventory Valuation & Expected Profit (Current Snapshot) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                {isAm
                  ? 'የተመዘገቡ ምርቶች ክምችት ዋጋ እና የሚጠበቅ ትርፍ'
                  : 'Registered Inventory Valuation & Expected Profit'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isAm
                  ? 'የአሁኑን ክምችት ያሳያል (በቀን ማጣሪያ አይቀየርም)።'
                  : 'Current live stock snapshot (not filtered by date range).'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center sm:flex sm:items-center sm:gap-5 sm:px-4">
              <div>
                <p className="text-[10px] font-medium text-slate-500">
                  {isAm ? 'ግዥ ዋጋ' : 'Cost'} ({summary.totalStockUnits})
                </p>
                <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {formatETB(summary.totalStockCost, language)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-500">
                  {isAm ? 'ሽያጭ ዋጋ' : 'Retail'}
                </p>
                <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {formatETB(summary.totalStockRetail, language)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-slate-500">
                  {isAm ? 'የሚጠበቅ ትርፍ' : 'Expected'}
                </p>
                <p
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    summary.totalExpectedStockProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {formatETB(summary.totalExpectedStockProfit, language)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile card list */}
        <div className="divide-y divide-slate-100 md:hidden">
          {summary.productRows.map((row) => (
            <div key={row.product.id} className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{row.product.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {row.product.sku} · {row.stock} {isAm ? 'ፍሬ' : 'units'}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${
                    row.expectedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                  }`}
                >
                  {row.expectedProfit >= 0 ? '+' : ''}
                  {formatETB(row.expectedProfit, language)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-[11px]">
                <div>
                  <span className="block text-slate-500">{isAm ? 'ትርፍ/ፍሬ' : 'Unit'}</span>
                  <span className="font-mono font-medium text-slate-800">
                    {formatETB(row.unitProfit, language)} ({row.marginPct}%)
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">{isAm ? 'ግዥ ዋጋ' : 'Cost'}</span>
                  <span className="font-mono text-slate-700">
                    {formatETB(row.costValue, language)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">{isAm ? 'ሽያጭ ዋጋ' : 'Retail'}</span>
                  <span className="font-mono text-slate-900">
                    {formatETB(row.retailValue, language)}
                  </span>
                </div>
              </div>
            </div>
          ))}
          {summary.productRows.length === 0 && (
            <p className="px-5 py-8 text-center text-xs text-slate-500">
              {isAm
                ? 'ምንም የተመዘገበ ምርት የለም። በ"ምርቶች" ገጽ ምርት ሲመዝግቡ እዚህ ይታያል።'
                : 'No products registered yet. Registered products and their profit appear here automatically.'}
            </p>
          )}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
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
                      {formatETB(row.unitProfit, language)} ({row.marginPct}%)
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
