import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { getExpenseCategoryLabel, translations } from '../i18n/translations';
import type { Expense, ExpenseCategory } from '../types/shop';
import { formatDateShort, formatETB } from '../utils/formatters';
import { formatReadableError } from '../lib/firebase/errors';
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const defaultBranchId =
    activeBranchId !== 'all' ? activeBranchId : branches[0]?.id ?? '';

  const [form, setForm] = useState({
    branchId: defaultBranchId,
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
        : { ...prev, branchId: defaultBranchId }
    );
  }, [branches, defaultBranchId]);

  const visibleExpenses = useMemo(
    () => expenses.filter((e) => activeBranchId === 'all' || e.branchId === activeBranchId),
    [expenses, activeBranchId]
  );

  const totalExpenses = visibleExpenses.reduce((s, e) => s + e.amount, 0);

  const openCreateModal = () => {
    setEditingExpense(null);
    setFormError(null);
    setForm({
      branchId: defaultBranchId,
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
    setFormError(null);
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
    if (isSubmitting || !form.title.trim()) return;
    const parsedAmount = Number(form.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError(
        isAm ? 'እባክዎ ትክክለኛ የወጪ መጠን (ከ 0 በላይ) ያስገቡ።' : 'Please enter a valid amount greater than 0.'
      );
      return;
    }
    const payload = {
      branchId: form.branchId || defaultBranchId || 'branch-main',
      title: form.title.trim(),
      category: form.category,
      amount: Math.max(0.01, Math.round(parsedAmount * 100) / 100),
      date: editingExpense ? editingExpense.date : new Date().toISOString(),
      paidBy: form.paidBy,
      note: form.note.trim() || undefined,
    };
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, payload);
      } else {
        await addExpense(payload);
      }
      setEditingExpense(null);
      setForm((prev) => ({ ...prev, title: '', amount: '', note: '' }));
      setModalOpen(false);
    } catch (err) {
      setFormError(formatReadableError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingExpense) return;
    setIsDeleting(true);
    setPageError(null);
    try {
      await deleteExpense(deletingExpense.id);
      setDeletingExpense(null);
    } catch (err) {
      setPageError(formatReadableError(err, language));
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
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap sm:min-h-[40px] sm:w-auto"
          >
            <Plus className="h-4 w-4" />
            {isAm ? 'ወጪ መዝግብ' : 'Record Expense'}
          </button>
        }
      />

      {pageError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{pageError}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <MetricCard
          label={isAm ? 'ጠቅላላ የተመዘገቡ ወጪዎች' : 'Total Recorded Expenses'}
          value={formatETB(totalExpenses, language)}
        />
        <MetricCard
          label={isAm ? 'የወጪ መዝገቦች' : 'Expense Entries'}
          value={String(visibleExpenses.length)}
        />
      </div>

      {visibleExpenses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {isAm ? 'ገና የተመዘገበ ወጪ የለም።' : 'No expenses recorded yet.'}
        </div>
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {visibleExpenses.map((exp) => (
              <div key={exp.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{exp.title}</p>
                    <p className="text-xs text-slate-500">
                      {getExpenseCategoryLabel(exp.category, language)} · {exp.paidBy}
                    </p>
                    {exp.note && <p className="mt-0.5 text-xs text-slate-500">{exp.note}</p>}
                  </div>
                  <div className="inline-flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(exp)}
                      aria-label={`${t.common.edit} ${exp.title}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingExpense(exp)}
                      aria-label={`${t.common.delete} ${exp.title}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                  <span className="text-slate-500">{formatDateShort(exp.date, language)}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatETB(exp.amount, language)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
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
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (isSubmitting) return;
          setModalOpen(false);
          setEditingExpense(null);
          setFormError(null);
        }}
        title={
          editingExpense
            ? (isAm ? 'ወጪ አስተካክል' : `${t.common.edit} Expense`)
            : (isAm ? 'ወጪ መዝግብ' : 'Record Expense')
        }
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {formError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{formError}</span>
            </div>
          )}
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
                step="any"
                min={0.01}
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
              disabled={isSubmitting}
              onClick={() => {
                setModalOpen(false);
                setEditingExpense(null);
                setFormError(null);
              }}
              className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 disabled:opacity-60"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[40px] rounded-lg bg-blue-600 px-4 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {isSubmitting ? (isAm ? 'በማስቀመጥ ላይ...' : 'Saving...') : t.common.save}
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
