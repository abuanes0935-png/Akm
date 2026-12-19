import React, { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getImeiStatusLabel, getPaymentMethodLabel, translations } from '../i18n/translations';
import type { Sale } from '../types/shop';
import { formatCustomerName, formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { ReceiptModal } from '../components/ui/ReceiptModal';

type ReportTab = 'sales' | 'imei' | 'credit';

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export const ReportsPage: React.FC = () => {
  const { language, persistenceMode, activeBranchId, sales, imeiUnits, products, customers } =
    useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [tab, setTab] = useState<ReportTab>('sales');
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);

  const visibleSales = useMemo(
    () => sales.filter((s) => activeBranchId === 'all' || s.branchId === activeBranchId),
    [sales, activeBranchId]
  );

  const visibleImeis = useMemo(
    () => imeiUnits.filter((u) => activeBranchId === 'all' || u.branchId === activeBranchId),
    [imeiUnits, activeBranchId]
  );

  const visibleCustomers = useMemo(
    () => customers.filter((c) => activeBranchId === 'all' || c.branchId === activeBranchId),
    [customers, activeBranchId]
  );

  const activeRowCount =
    tab === 'sales'
      ? visibleSales.length
      : tab === 'imei'
      ? visibleImeis.length
      : visibleCustomers.length;

  const downloadCsv = () => {
    let rows: string[] = [];
    if (tab === 'sales') {
      rows = [
        ['Invoice', 'Customer', 'Date', 'Method', 'Total(ETB)', 'Paid(ETB)', 'Debt(ETB)'].map(csvCell).join(','),
        ...visibleSales.map((s) =>
          [
            s.invoiceNumber,
            formatCustomerName(s.customerName, language),
            s.date,
            s.paymentMethod,
            s.total,
            s.paidAmount,
            s.debtAmount,
          ]
            .map(csvCell)
            .join(',')
        ),
      ];
    } else if (tab === 'imei') {
      rows = [
        ['Product', 'IMEI1', 'IMEI2', 'Condition', 'Status', 'Cost(ETB)'].map(csvCell).join(','),
        ...visibleImeis.map((u) => {
          const p = products.find((item) => item.id === u.productId)?.name ?? '';
          return [p, u.imei1, u.imei2 ?? '', u.condition, u.status, u.costPrice]
            .map(csvCell)
            .join(',');
        }),
      ];
    } else {
      rows = [
        ['Customer', 'Phone', 'CreditLimit(ETB)', 'OutstandingDebt(ETB)'].map(csvCell).join(','),
        ...visibleCustomers.map((c) =>
          [c.name, c.phone, c.creditLimit, c.outstandingDebt].map(csvCell).join(',')
        ),
      ];
    }

    const csv = `\uFEFF${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ab-mobil-${tab}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${t.demoRecordBadge} · ${isAm ? 'CSV ማውረድ' : 'CSV Export'}`
            : (isAm ? 'CSV ማውረድ' : 'CSV Export')
        }
        title={t.pages.reports}
        subtitle={
          isAm
            ? 'የሽያጭ ደረሰኞችን፣ የ IMEI ክምችትን እና የደንበኞችን የብድር ሪፖርት ይመርምሩ።'
            : 'Audit sales invoices, IMEI serial inventory, and customer credit aging.'
        }
        action={
          <button
            type="button"
            disabled={activeRowCount === 0}
            onClick={downloadCsv}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Download className="h-4 w-4" />
            {isAm ? 'CSV አውርድ' : 'Export CSV'}
          </button>
        }
      />

      <div className="flex w-full items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 p-1 sm:w-fit">
        {(
          [
            { id: 'sales', label: isAm ? 'የሽያጭ መዝገብ' : 'Sales Ledger' },
            { id: 'imei', label: isAm ? 'የ IMEI ክምችት' : 'IMEI Inventory' },
            { id: 'credit', label: isAm ? 'የደንበኞች ብድር' : 'Customer Credit Aging' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[38px] shrink-0 rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap sm:min-h-[34px] ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {activeRowCount === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'በዚህ ቅርንጫፍ የተመዘገበ ሪፖርት የለም።' : 'No report records found for this branch.'}
        </div>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="space-y-3 md:hidden">
            {tab === 'sales' &&
              visibleSales.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold text-slate-900">{s.invoiceNumber}</p>
                      <p className="truncate text-sm font-medium text-slate-800">
                        {formatCustomerName(s.customerName, language)}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatETB(s.total, language)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {getPaymentMethodLabel(s.paymentMethod, language)} · {formatDateShort(s.date, language)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptSale(s)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3 w-3" />
                      {isAm ? 'ደረሰኝ' : 'Receipt'}
                    </button>
                  </div>
                </div>
              ))}

            {tab === 'imei' &&
              visibleImeis.map((u) => {
                const prod = products.find((p) => p.id === u.productId);
                return (
                  <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 truncate text-sm font-medium text-slate-900">
                        {prod?.name ?? '-'}
                      </p>
                      <p className="shrink-0 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {formatETB(u.costPrice, language)}
                      </p>
                    </div>
                    <p className="break-all font-mono text-xs text-slate-700">IMEI 1: {u.imei1}</p>
                    {u.imei2 && (
                      <p className="break-all font-mono text-xs text-slate-500">IMEI 2: {u.imei2}</p>
                    )}
                    <p className="text-xs text-slate-600">{getImeiStatusLabel(u.status, language)}</p>
                  </div>
                );
              })}

            {tab === 'credit' &&
              visibleCustomers.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{c.name}</p>
                      <p className="font-mono text-xs text-slate-500">{c.phone}</p>
                    </div>
                    <p
                      className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                        c.outstandingDebt > 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {formatETB(c.outstandingDebt, language)}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {isAm ? 'የብድር ገደብ' : 'Credit Limit'}:{' '}
                    <span className="font-mono text-slate-700">{formatETB(c.creditLimit, language)}</span>
                  </p>
                </div>
              ))}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              {tab === 'sales' && (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">{isAm ? 'ደረሰኝ' : 'Invoice'}</th>
                      <th className="px-4 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                      <th className="px-4 py-3">{t.common.date}</th>
                      <th className="px-4 py-3">{isAm ? 'የክፍያ ዘዴ' : 'Method'}</th>
                      <th className="px-4 py-3 text-right">{isAm ? 'ጠቅላላ' : 'Total'}</th>
                      <th className="px-5 py-3 text-right">{isAm ? 'ደረሰኝ' : 'Receipt'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleSales.map((s) => (
                      <tr key={s.id}>
                        <td className="px-5 py-3 font-mono text-xs font-medium">{s.invoiceNumber}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {formatCustomerName(s.customerName, language)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{formatDateShort(s.date, language)}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {getPaymentMethodLabel(s.paymentMethod, language)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                          {formatETB(s.total, language)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setReceiptSale(s)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            {isAm ? 'ደረሰኝ' : 'Receipt'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'imei' && (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">{isAm ? 'ስልክ' : 'Device'}</th>
                      <th className="px-4 py-3">IMEI 1</th>
                      <th className="px-4 py-3">IMEI 2</th>
                      <th className="px-4 py-3">{t.common.status}</th>
                      <th className="px-5 py-3 text-right">{isAm ? 'የአንዱ መግዣ ዋጋ' : 'Unit Cost'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleImeis.map((u) => {
                      const prod = products.find((p) => p.id === u.productId);
                      return (
                        <tr key={u.id}>
                          <td className="px-5 py-3 text-slate-900">{prod?.name ?? '-'}</td>
                          <td className="px-4 py-3 font-mono text-xs">{u.imei1}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500">{u.imei2 ?? '-'}</td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            {getImeiStatusLabel(u.status, language)}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                            {formatETB(u.costPrice, language)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {tab === 'credit' && (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                      <th className="px-4 py-3">{isAm ? 'ስልክ' : 'Phone'}</th>
                      <th className="px-4 py-3 text-right">{isAm ? 'የብድር ገደብ' : 'Credit Limit'}</th>
                      <th className="px-5 py-3 text-right">{isAm ? 'ያልተከፈለ ዕዳ' : 'Outstanding Debt'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleCustomers.map((c) => (
                      <tr key={c.id}>
                        <td className="px-5 py-3 font-medium text-slate-900">{c.name}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.phone}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {formatETB(c.creditLimit, language)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                          {formatETB(c.outstandingDebt, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}

      <ReceiptModal
        receipt={receiptSale ? { kind: 'sale', sale: receiptSale } : null}
        onClose={() => setReceiptSale(null)}
      />
    </div>
  );
};
