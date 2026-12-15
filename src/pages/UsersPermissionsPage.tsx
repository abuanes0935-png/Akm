import React, { useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { UserRole } from '../types/shop';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

const ROLE_MATRIX: {
  capability: string;
  owner: boolean;
  manager: boolean;
  cashier: boolean;
  inventory_clerk: boolean;
}[] = [
  { capability: 'POS Checkout & Invoices', owner: true, manager: true, cashier: true, inventory_clerk: false },
  { capability: 'Register Products & IMEI Units', owner: true, manager: true, cashier: false, inventory_clerk: true },
  { capability: 'Approve Customer Credit Sales', owner: true, manager: true, cashier: false, inventory_clerk: false },
  { capability: 'View Cost Prices & Profit Margins', owner: true, manager: true, cashier: false, inventory_clerk: false },
  { capability: 'Manage Staff & Branch Settings', owner: true, manager: false, cashier: false, inventory_clerk: false },
];

export const UsersPermissionsPage: React.FC = () => {
  const { language, users, branches, toggleUserActive, addUser } = useShopStore();
  const t = translations[language];
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'cashier' as UserRole,
    branchId: branches[0]?.id ?? '',
  });

  useEffect(() => {
    setForm((prev) =>
      branches.some((b) => b.id === prev.branchId)
        ? prev
        : { ...prev, branchId: branches[0]?.id ?? '' }
    );
  }, [branches]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) return;
    addUser({
      name: form.name.trim(),
      email: form.email.trim(),
      role: form.role,
      branchId: form.branchId || branches[0]?.id || 'branch-main',
      active: true,
    });
    setForm({ name: '', email: '', role: 'cashier', branchId: branches[0]?.id ?? '' });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${users.length} staff profiles · ${t.demoRecordBadge}`}
        title={t.pages.users}
        subtitle="Role-based staff accounts prepared for Phase 2 Supabase Auth & Row-Level Security."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Staff Member
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Staff Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">{t.common.branch}</th>
                <th className="px-4 py-3">{t.common.status}</th>
                <th className="px-5 py-3 text-right">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const branch = branches.find((b) => b.id === u.branchId)?.name ?? '-';
                return (
                  <tr key={u.id}>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium capitalize text-slate-700">
                      {u.role.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{branch}</td>
                    <td className="px-4 py-3.5 text-xs font-medium">
                      <span className={u.active ? 'text-emerald-700' : 'text-slate-400'}>
                        {u.active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => toggleUserActive(u.id)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {u.active ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Permission Matrix */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Permission Matrix (Phase 2 RLS Blueprint)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Capability</th>
                <th className="px-4 py-3 text-center">Owner</th>
                <th className="px-4 py-3 text-center">Manager</th>
                <th className="px-4 py-3 text-center">Cashier</th>
                <th className="px-4 py-3 text-center">Inventory Clerk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLE_MATRIX.map((row) => (
                <tr key={row.capability}>
                  <td className="px-5 py-3 text-xs font-medium text-slate-800">{row.capability}</td>
                  {(['owner', 'manager', 'cashier', 'inventory_clerk'] as const).map((role) => (
                    <td key={role} className="px-4 py-3 text-center">
                      {row[role] ? (
                        <Check className="mx-auto h-4 w-4 text-emerald-700" />
                      ) : (
                        <X className="mx-auto h-4 w-4 text-slate-300" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Staff Member">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Full Name</label>
            <input
              required
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Role</label>
              <select
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              >
                <option value="owner">Owner</option>
                <option value="manager">Manager</option>
                <option value="cashier">Cashier</option>
                <option value="inventory_clerk">Inventory Clerk</option>
              </select>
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
