import React, { useMemo, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getPaymentMethodLabel, translations } from '../i18n/translations';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';
import { Modal } from '../components/ui/Modal';

export const CreditManagementPage: React.FC = () => {
  const { language, persistenceMode, customers, creditPayments, activeBranchId, recordCreditPayment } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';

  const debtors = useMemo(
    () =>
      customers.filter(
        (c) => c.outstandingDebt > 0 && (activeBranchId === 'all' || c.branchId === activeBranchId)
      ),
    [customers, activeBranchId]
  );

  const visiblePayments = useMemo(
    () => creditPayments.filter((p) => activeBranchId === 'all' || p.branchId === activeBranchId),
    [creditPayments, activeBranchId]
  );

  const totalReceivable = debtors.reduce((s, c) => s + c.outstandingDebt, 0);
  const totalCollected = visiblePayments.reduce((s, p) => s + p.amount, 0);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'telebirr' | 'cbe_transfer'>('cbe_transfer');
  const [note, setNote] = useState('');

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const handlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const payAmt = Math.min(selectedCustomer.outstandingDebt, Math.max(0.01, Number(amount) || 0));
    recordCreditPayment({
      branchId: selectedCustomer.branchId,
      customerId: selectedCustomer.id,
      amount: payAmt,
      method,
      note: note.trim() || (isAm ? 'የብድር ክፍያ' : 'Installment repayment'),
    });
    setSelectedCustomerId(null);
    setAmount('');
    setNote('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={
          persistenceMode === 'demo'
            ? `${debtors.length} ${isAm ? 'ንቁ ዕዳዎች' : 'active balances'} · ${t.demoRecordBadge}`
            : `${debtors.length} ${isAm ? 'ንቁ ዕዳዎች' : 'active balances'}`
        }
        title={t.pages.credit}
        subtitle={
          isAm
            ? 'የደንበኞችን የብድር ቀሪ ዕዳ ይከታተሉ እና የክፍያ መዝገቦችን ያስገቡ።'
            : 'Track customer credit balances and record installment settlements.'
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <MetricCard
          label={t.dashboard.outstandingDebts}
          value={formatETB(totalReceivable, language)}
          tone={totalReceivable > 0 ? 'danger' : 'positive'}
        />
        <MetricCard
          label={isAm ? 'ንቁ የብድር ሂሳቦች' : 'Active Credit Accounts'}
          value={String(debtors.length)}
        />
        <div className="col-span-2 sm:col-span-1">
          <MetricCard
            label={isAm ? 'የተመዘገቡ የብድር ክፍያዎች' : 'Recorded Settlements'}
            value={formatETB(totalCollected, language)}
            tone="positive"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'ያልተከፈሉ ሂሳቦች' : 'Outstanding Accounts'}
          </h2>
        </div>

        <div className="divide-y divide-slate-100 md:hidden">
          {debtors.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-500">
              {isAm ? 'ሁሉም የደንበኞች የብድር ሂሳቦች ተከፍለዋል።' : 'All customer credit balances are settled.'}
            </p>
          ) : (
            debtors.map((c) => (
              <div key={c.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                    <p className="font-mono text-xs text-slate-500">{c.phone}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xs font-semibold text-red-700 tabular-nums">
                      {formatETB(c.outstandingDebt, language)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isAm ? 'ገደብ' : 'Limit'}: {formatETB(c.creditLimit, language)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomerId(c.id);
                    setAmount(String(c.outstandingDebt));
                  }}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  {isAm ? 'ክፍያ መዝግብ' : 'Record Payment'}
                </button>
              </div>
            ))
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'የብድር ገደብ' : 'Credit Limit'}</th>
                <th className="px-4 py-3 text-right">{isAm ? 'ቀሪ ዕዳ' : 'Balance Due'}</th>
                <th className="px-5 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {debtors.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{c.name}</p>
                    <p className="font-mono text-xs text-slate-500">{c.phone}</p>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                    {formatETB(c.creditLimit, language)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-red-700 tabular-nums">
                    {formatETB(c.outstandingDebt, language)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId(c.id);
                        setAmount(String(c.outstandingDebt));
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      {isAm ? 'ክፍያ መዝግብ' : 'Record Payment'}
                    </button>
                  </td>
                </tr>
              ))}
              {debtors.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                    {isAm ? 'ሁሉም የደንበኞች የብድር ሂሳቦች ተከፍለዋል።' : 'All customer credit balances are settled.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            {isAm ? 'የቅርብ ጊዜ የብድር ክፍያዎች' : 'Recent Credit Payments'}
          </h2>
        </div>

        {visiblePayments.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-500">
            {isAm ? 'እስካሁን የተመዘገበ የብድር ክፍያ የለም።' : 'No credit payments recorded yet.'}
          </p>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {visiblePayments.map((p) => {
                const cust = customers.find((c) => c.id === p.customerId)?.name ?? '-';
                return (
                  <div key={p.id} className="space-y-1 px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-medium text-slate-900">{cust}</p>
                      <p className="shrink-0 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {formatETB(p.amount, language)}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600">
                      {getPaymentMethodLabel(p.method, language)} · {formatDateShort(p.date, language)}
                    </p>
                    {p.note && <p className="text-[11px] text-slate-500">{p.note}</p>}
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">{isAm ? 'ደንበኛ' : 'Customer'}</th>
                    <th className="px-4 py-3">{isAm ? 'የክፍያ ዘዴ' : 'Method'}</th>
                    <th className="px-4 py-3">{isAm ? 'ማስታወሻ' : 'Note'}</th>
                    <th className="px-4 py-3">{t.common.date}</th>
                    <th className="px-5 py-3 text-right">{t.common.amount}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePayments.map((p) => {
                    const cust = customers.find((c) => c.id === p.customerId)?.name ?? '-';
                    return (
                      <tr key={p.id}>
                        <td className="px-5 py-3 font-medium text-slate-900">{cust}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {getPaymentMethodLabel(p.method, language)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{p.note}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{formatDateShort(p.date, language)}</td>
                        <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                          {formatETB(p.amount, language)}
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

      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomerId(null)}
        title={`${isAm ? 'ክፍያ መዝግብ' : 'Record Payment'} · ${selectedCustomer?.name ?? ''}`}
        subtitle={`${isAm ? 'የአሁኑ ቀሪ ዕዳ' : 'Current Balance'}: ${formatETB(selectedCustomer?.outstandingDebt ?? 0, language)}`}
      >
        <form onSubmit={handlePayment} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የተከፈለ መጠን (ብር)' : 'Amount Paid (ETB)'}
            </label>
            <input
              required
              type="number"
              step="any"
              min={0.01}
              max={selectedCustomer?.outstandingDebt ?? undefined}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የክፍያ ዘዴ' : 'Method'}
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'cash' | 'telebirr' | 'cbe_transfer')}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="cbe_transfer">{getPaymentMethodLabel('cbe_transfer', language)}</option>
              <option value="telebirr">{getPaymentMethodLabel('telebirr', language)}</option>
              <option value="cash">{getPaymentMethodLabel('cash', language)}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'ማጣቀሻ / ማስታወሻ' : 'Reference / Note'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isAm ? 'የዝውውር ማጣቀሻ ወይም የደረሰኝ ቁጥር' : 'Transaction ref or receipt number'}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSelectedCustomerId(null)}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
            >
              {isAm ? 'ክፍያውን አረጋግጥ' : 'Confirm Settlement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
