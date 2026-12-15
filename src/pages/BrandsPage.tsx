import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const BrandsPage: React.FC = () => {
  const { language, brands, products, addBrand } = useShopStore();
  const t = translations[language];
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [supportNote, setSupportNote] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addBrand({ name: name.trim(), country: country.trim() || '-', supportNote: supportNote.trim() || '-' });
    setName('');
    setCountry('');
    setSupportNote('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${brands.length} ${t.common.totalCount} · ${t.demoRecordBadge}`}
        title={t.pages.brands}
        subtitle="Manage smartphone manufacturers and accessory OEMs with warranty partner notes."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {t.common.add} {t.products.brand}
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {brands.map((brand) => {
          const productCount = products.filter((p) => p.brandId === brand.id).length;
          return (
            <div key={brand.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-slate-900">{brand.name}</h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {productCount} SKUs
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">Origin: {brand.country}</p>
              <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-700">
                {brand.supportNote}
              </p>
            </div>
          );
        })}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`${t.common.add} ${t.products.brand}`}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Brand Name</label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Country</label>
            <input
              type="text"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Service / Warranty Note</label>
            <input
              type="text"
              value={supportNote}
              onChange={(e) => setSupportNote(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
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
