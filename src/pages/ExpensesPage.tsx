import React, { useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { ExpenseCategory } from '../types/shop';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';
import { Modal } from '../components/ui/Modal';

export const ExpensesPage: React.FC = () => {
  const { language, expenses, branches, activeBranchId, addExpense } = useShopStore();
  const t = translations[language];
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    branchId: branches[0]?.id ?? '',
    title: '',
    category: 'utilities' as ExpenseCategory,
    amount: '',
    paidBy: 'CBE Business Transfer',
    note: '',
  });

  useEffect(() => {
    setForm((prev) =>
      branches.some((b) => b.id === prev.branchId)
        ? prev
        : { ...prev, branchId: branches[0]?.id ?? '' }
    );
  }, [branches]);

  const visibleExpenses = useMemo(
    () => expenses.filter((e) => activeBranchId === 'all' || e.branchId === activeBranchId),
    [expenses, activeBranchId]
  );

  const totalExpenses = visibleExpenses.reduce((s, e) => s + e.amount, 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    addExpense({
      branchId: form.branchId || branches[0]?.id || 'branch-main',
      title: form.title.trim(),
      category: form.category,
      amount: Math.max(0, Number(form.amount) || 0),
      date: new Date().toISOString(),
      paidBy: form.paidBy,
      note: form.note.trim() || undefined,
    });
    setForm((prev) => ({ ...prev, title: '', amount: '', note: '' }));
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${visibleExpenses.length} ${t.common.totalCount} · ${t.demoRecordBadge}`}
        title={t.pages.expenses}
        subtitle="Record storefront rent, utilities, staff salaries, and transit expenses."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Record Expense
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard
          label="Total Recorded Expenses (Demo)"
          value={formatETB(totalExpenses, language)}
        />
        <MetricCard label="Expense Entries" value={String(visibleExpenses.length)} />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Description</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Paid By</th>
                <th className="px-4 py-3">{t.common.date}</th>
                <th className="px-5 py-3 text-right">{t.common.amount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleExpenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{exp.title}</p>
                    {exp.note && <p className="text-xs text-slate-500">{exp.note}</p>}
                  </td>
                  <td className="px-4 py-3.5 text-xs capitalize text-slate-700">{exp.category}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">{exp.paidBy}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                    {formatDateShort(exp.date)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatETB(exp.amount, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Record Expense">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Expense Title</label>
            <input
              required
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="rent">Rent</option>
                <option value="utilities">Utilities</option>
                <option value="salaries">Salaries</option>
                <option value="marketing">Marketing</option>
                <option value="logistics">Logistics</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Amount (ETB)</label>
              <input
                required
                type="number"
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">{t.common.branch}</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Payment Account</label>
              <input
                type="text"
                value={form.paidBy}
                onChange={(e) => setForm({ ...form, paidBy: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
