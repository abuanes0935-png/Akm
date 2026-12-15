import React from 'react';
import { Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import { translations } from '../../i18n/translations';
import type { Language } from '../../types/shop';

interface ConfirmDeleteModalProps {
  open: boolean;
  language: Language;
  itemName?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  open,
  language,
  itemName,
  loading = false,
  onCancel,
  onConfirm,
}) => {
  const t = translations[language].common;

  return (
    <Modal open={open} onClose={onCancel} title={t.confirmDeleteTitle}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-900">
          <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <div className="space-y-1">
            <p className="font-medium">{t.confirmDeleteMessage}</p>
            {itemName && <p className="font-semibold text-slate-900">{itemName}</p>}
          </div>
        </div>
        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[40px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="min-h-[40px] rounded-lg bg-red-600 px-4 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
          >
            {loading ? (language === 'am' ? 'በማጥፋት ላይ...' : 'Deleting...') : t.delete}
          </button>
        </div>
      </div>
    </Modal>
  );
};
