import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { formatETB } from '../utils/formatters';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const SuppliersPage: React.FC = () => {
  const { language, suppliers, addSupplier } = useShopStore();
  const t = translations[language];
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    city: 'Addis Ababa',
    balancePayable: '0',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    addSupplier({
      name: form.name.trim(),
      contactPerson: form.contactPerson.trim() || '-',
      phone: form.phone.trim() || '-',
      email: form.email.trim() || '-',
      city: form.city.trim() || '-',
      balancePayable: Number(form.balancePayable) || 0,
    });
    setForm({ name: '', contactPerson: '', phone: '', email: '', city: 'Addis Ababa', balancePayable: '0' });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${suppliers.length} ${t.common.totalCount} · ${t.demoRecordBadge}`}
        title={t.pages.suppliers}
        subtitle="Wholesalers, import distributors, and payable balance tracking."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Supplier
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Supplier Name</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">City</th>
                <th className="px-5 py-3 text-right">Balance Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{s.name}</p>
                    <p className="text-xs text-slate-500">{s.email}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="text-xs font-medium text-slate-800">{s.contactPerson}</p>
                    <p className="font-mono text-xs text-slate-500">{s.phone}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-600">{s.city}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {formatETB(s.balancePayable, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Supplier">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Company Name</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Contact Person</label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 font-mono text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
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
