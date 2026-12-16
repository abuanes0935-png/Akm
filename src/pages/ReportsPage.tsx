import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getImeiStatusLabel, getPaymentMethodLabel, translations } from '../i18n/translations';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';

type ReportTab = 'sales' | 'imei' | 'credit';

export const ReportsPage: React.FC = () => {
  const { language, persistenceMode, sales, imeiUnits, products, customers } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const [tab, setTab] = useState<ReportTab>('sales');

  const downloadCsv = () => {
    let csv = '';
    if (tab === 'sales') {
      csv = ['Invoice,Customer,Date,Method,Total(ETB),Paid(ETB),Debt(ETB)']
        .concat(
          sales.map(
            (s) =>
              `${s.invoiceNumber},"${s.customerName}",${s.date},${s.paymentMethod},${s.total},${s.paidAmount},${s.debtAmount}`
          )
        )
        .join('\n');
    } else if (tab === 'imei') {
      csv = ['Product,IMEI1,IMEI2,Condition,Status,Cost(ETB)']
        .concat(
          imeiUnits.map((u) => {
            const p = products.find((item) => item.id === u.productId)?.name ?? '';
            return `"${p}",${u.imei1},${u.imei2 ?? ''},${u.condition},${u.status},${u.costPrice}`;
          })
        )
        .join('\n');
    } else {
      csv = ['Customer,Phone,CreditLimit(ETB),OutstandingDebt(ETB)']
        .concat(
          customers.map((c) => `"${c.name}",${c.phone},${c.creditLimit},${c.outstandingDebt}`)
        )
        .join('\n');
    }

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
            onClick={downloadCsv}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {isAm ? 'CSV አውርድ' : 'Export CSV'}
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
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
            className={`min-h-[34px] rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          {tab === 'sales' && (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">{isAm ? 'ደረሰኝ' : 'Invoice'}</th>
                  <th className="px-4 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                  <th className="px-4 py-3">{t.common.date}</th>
                  <th className="px-4 py-3">{isAm ? 'የክፍያ ዘዴ' : 'Method'}</th>
                  <th className="px-5 py-3 text-right">{isAm ? 'ጠቅላላ' : 'Total'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="px-5 py-3 font-mono text-xs font-medium">{s.invoiceNumber}</td>
                    <td className="px-4 py-3 text-slate-700">{s.customerName}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateShort(s.date, language)}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {getPaymentMethodLabel(s.paymentMethod, language)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatETB(s.total, language)}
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
                {imeiUnits.map((u) => {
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
                {customers.map((c) => (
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
    </div>
  );
};
