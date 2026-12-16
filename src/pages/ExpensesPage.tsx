import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getExpenseCategoryLabel, translations } from '../i18n/translations';
import type { Expense, ExpenseCategory } from '../types/shop';
import { formatDateShort, formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { MetricCard } from '../components/ui/MetricCard';
import { Modal } from '../components/ui/Modal';
import { ConfirmDeleteModal } from '../components/ui/ConfirmDeleteModal';

export const ExpensesPage: React.FC = () => {
  const {
    language,
    persistenceMode,
    expenses,
    branches,
    activeBranchId,
    addExpense,
    updateExpense,
    deleteExpense,
  } = useShopStore();
  const t = translations[language];
  const isAm = language === 'am';
  const defaultPaidBy = isAm ? 'የንግድ ባንክ (CBE) ዝውውር' : 'CBE Business Transfer';
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [form, setForm] = useState({
    branchId: branches[0]?.id ?? '',
    title: '',
    category: 'utilities' as ExpenseCategory,
    amount: '',
    paidBy: defaultPaidBy,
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

  const openCreateModal = () => {
    setEditingExpense(null);
    setForm({
      branchId: branches[0]?.id ?? '',
      title: '',
      category: 'utilities',
      amount: '',
      paidBy: defaultPaidBy,
      note: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (exp: Expense) => {
    setEditingExpense(exp);
    setForm({
      branchId: exp.branchId,
      title: exp.title,
      category: exp.category,
      amount: String(exp.amount),
      paidBy: exp.paidBy,
      note: exp.note ?? '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const payload = {
      branchId: form.branchId || branches[0]?.id || 'branch-main',
      title: form.title.trim(),
      category: form.category,
      amount: Math.max(1, Number(form.amount) || 1),
      date: editingExpense ? editingExpense.date : new Date().toISOString(),
      paidBy: form.paidBy,
      note: form.note.trim() || undefined,
    };
    if (editingExpense) {
      await updateExpense(editingExpense.id, payload);
    } else {
      await addExpense(payload);
    }
    setEditingExpense(null);
    setForm((prev) => ({ ...prev, title: '', amount: '', note: '' }));
    setModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!deletingExpense) return;
    setIsDeleting(true);
    try {
      await deleteExpense(deletingExpense.id);
      setDeletingExpense(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${visibleExpenses.length} ${t.common.totalCount}${persistenceMode === 'demo' ? ` · ${t.demoRecordBadge}` : ''}`}
        title={t.pages.expenses}
        subtitle={
          isAm
            ? 'የሱቅ ኪራይ፣ መብራት/ውሃ/ኢንተርኔት፣ የሰራተኛ ደመወዝ እና የትራንስፖርት ወጪዎችን ይመዝግቡ።'
            : 'Record storefront rent, utilities, staff salaries, and transit expenses.'
        }
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'ወጪ መዝግብ' : 'Record Expense'}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricCard
          label={isAm ? 'ጠቅላላ የተመዘገቡ ወጪዎች' : 'Total Recorded Expenses'}
          value={formatETB(totalExpenses, language)}
        />
        <MetricCard
          label={isAm ? 'የወጪ መዝገቦች' : 'Expense Entries'}
          value={String(visibleExpenses.length)}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">{isAm ? 'መግለጫ' : 'Description'}</th>
                <th className="px-4 py-3">{isAm ? 'ምድብ' : 'Category'}</th>
                <th className="px-4 py-3">{isAm ? 'የተከፈለበት' : 'Paid By'}</th>
                <th className="px-4 py-3">{t.common.date}</th>
                <th className="px-4 py-3 text-right">{t.common.amount}</th>
                <th className="px-5 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleExpenses.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{exp.title}</p>
                    {exp.note && <p className="text-xs text-slate-500">{exp.note}</p>}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-700">
                    {getExpenseCategoryLabel(exp.category, language)}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">{exp.paidBy}</td>
                  <td className="px-4 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                    {formatDateShort(exp.date, language)}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatETB(exp.amount, language)}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(exp)}
                        aria-label={`${t.common.edit} ${exp.title}`}
                        title={t.common.edit}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingExpense(exp)}
                        aria-label={`${t.common.delete} ${exp.title}`}
                        title={t.common.delete}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        title={
          editingExpense
            ? (isAm ? 'ወጪ አስተካክል' : `${t.common.edit} Expense`)
            : (isAm ? 'ወጪ መዝግብ' : 'Record Expense')
        }
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isAm ? 'የወጪ ርዕስ' : 'Expense Title'}
            </label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ምድብ' : 'Category'}</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="rent">{getExpenseCategoryLabel('rent', language)}</option>
                <option value="utilities">{getExpenseCategoryLabel('utilities', language)}</option>
                <option value="salaries">{getExpenseCategoryLabel('salaries', language)}</option>
                <option value="marketing">{getExpenseCategoryLabel('marketing', language)}</option>
                <option value="logistics">{getExpenseCategoryLabel('logistics', language)}</option>
                <option value="other">{getExpenseCategoryLabel('other', language)}</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'መጠን (ብር)' : 'Amount (ETB)'}
              </label>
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
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isAm ? 'የክፍያ ሂሳብ' : 'Payment Account'}
              </label>
              <input
                type="text"
                value={form.paidBy}
                onChange={(e) => setForm({ ...form, paidBy: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">{isAm ? 'ማስታወሻ' : 'Note'}</label>
              <input
                type="text"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingExpense(null);
              }}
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

      <ConfirmDeleteModal
        open={Boolean(deletingExpense)}
        language={language}
        itemName={
          deletingExpense
            ? `${deletingExpense.title} (${formatETB(deletingExpense.amount, language)})`
            : undefined
        }
        loading={isDeleting}
        onCancel={() => setDeletingExpense(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
