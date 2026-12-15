import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useShopStore } from '../context/ShopStoreContext';
import { translations } from '../i18n/translations';
import type { TrackingType } from '../types/shop';
import { PageHeader } from '../components/ui/PageHeader';
import { Modal } from '../components/ui/Modal';

export const CategoriesPage: React.FC = () => {
  const { language, categories, products, addCategory } = useShopStore();
  const t = translations[language];
  const [modalOpen, setModalOpen] = useState(false);
  const [nameEn, setNameEn] = useState('');
  const [nameAm, setNameAm] = useState('');
  const [trackingType, setTrackingType] = useState<TrackingType>('quantity');
  const [description, setDescription] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameEn.trim()) return;
    addCategory({
      nameEn: nameEn.trim(),
      nameAm: nameAm.trim() || nameEn.trim(),
      trackingType,
      description: description.trim(),
    });
    setNameEn('');
    setNameAm('');
    setDescription('');
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta={`${categories.length} ${t.common.totalCount} · ${t.demoRecordBadge}`}
        title={t.pages.categories}
        subtitle="Configure IMEI-tracked device categories vs quantity-tracked accessory categories."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {t.common.add} {t.pages.categories}
          </button>
        }
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Category (EN / አማ)</th>
                <th className="px-5 py-3">{t.products.trackingMode}</th>
                <th className="px-5 py-3">Description</th>
                <th className="px-5 py-3 text-right">Products</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => {
                const count = products.filter((p) => p.categoryId === cat.id).length;
                return (
                  <tr key={cat.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{cat.nameEn}</p>
                      <p className="text-xs text-slate-500">{cat.nameAm}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-medium text-slate-700">
                      {cat.trackingType === 'imei' ? 'IMEI Unit Tracking' : 'Quantity Tracking'}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">{cat.description}</td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {count}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`${t.common.add} ${t.pages.categories}`}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Name (English)</label>
            <input
              required
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Name (Amharic)</label>
            <input
              type="text"
              value={nameAm}
              onChange={(e) => setNameAm(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">{t.products.trackingMode}</label>
            <select
              value={trackingType}
              onChange={(e) => setTrackingType(e.target.value as TrackingType)}
              className="min-h-[40px] w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-blue-600 focus:outline-none"
            >
              <option value="imei">IMEI Tracking (Smartphones / Cellular)</option>
              <option value="quantity">Quantity Tracking (Accessories)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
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
