import React, { useMemo, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';
import { Modal } from '../components/ui/Modal';

export const CreditManagementPage: React.FC = () => {
  const { language, persistenceMode, customers, creditPayments, activeBranchId, recordCreditPayment } = useShopStore();
  const t = translations[language];

  const debtors = useMemo(
    () =>
      customers.filter(
        (c) => c.outstandingDebt > 0 && (activeBranchId === 'all' || c.branchId === activeBranchId)
      ),
    [customers, activeBranchId]
  );

  const totalReceivable = debtors.reduce((s, c) => s + c.outstandingDebt, 0);
  const totalCollected = creditPayments.reduce((s, p) => s + p.amount, 0);

  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'telebirr' | 'cbe_transfer'>('cbe_transfer');
  const [note, setNote] = useState('');

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const handlePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    const payAmt = Math.min(selectedCustomer.outstandingDebt, Math.max(1, Number(amount) || 0));
    recordCreditPayment({
      branchId: selectedCustomer.branchId,
      customerId: selectedCustomer.id,
      amount: payAmt,
      method,
      note: note.trim() || 'Installment repayment',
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
            ? `${debtors.length} active balances · ${t.demoRecordBadge}`
            : `${debtors.length} active balances`
        }
        title={t.pages.credit}
        subtitle="Track customer credit balances and record installment settlements."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label={t.dashboard.outstandingDebts}
          value={formatETB(totalReceivable, language)}
          tone={totalReceivable > 0 ? 'danger' : 'positive'}
        />
        <MetricCard label="Active Credit Accounts" value={String(debtors.length)} />
        <MetricCard
          label="Recorded Settlements"
          value={formatETB(totalCollected, language)}
          tone="positive"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Outstanding Accounts</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Customer</th>
                <th className="px-4 py-3 text-right">Credit Limit</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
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
                      Record Payment
                    </button>
                  </td>
                </tr>
              ))}
              {debtors.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-500">
                    All customer credit balances are settled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Recent Credit Payments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Customer</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3">{t.common.date}</th>
                <th className="px-5 py-3 text-right">{t.common.amount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {creditPayments.map((p) => {
                const cust = customers.find((c) => c.id === p.customerId)?.name ?? '-';
                return (
                  <tr key={p.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{cust}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 uppercase">
                      {p.method.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.note}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDateShort(p.date)}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      {formatETB(p.amount, language)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomerId(null)}
        title={`Record Payment · ${selectedCustomer?.name ?? ''}`}
        subtitle={`Current Balance: ${formatETB(selectedCustomer?.outstandingDebt ?? 0, language)}`}
      >
        <form onSubmit={handlePayment} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Amount Paid (ETB)</label>
            <input
              required
              type="number"
              min={1}
              max={selectedCustomer?.outstandingDebt ?? undefined}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'cash' | 'telebirr' | 'cbe_transfer')}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            >
              <option value="cbe_transfer">CBE Bank Transfer</option>
              <option value="telebirr">Telebirr</option>
              <option value="cash">Cash</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Reference / Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Transaction ref or receipt number"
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
              Confirm Settlement
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
