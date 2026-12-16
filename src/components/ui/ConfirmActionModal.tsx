import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Modal } from './Modal';

export interface ConfirmDetailRow {
  label: string;
  value: string;
}

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  details?: ConfirmDetailRow[];
  confirmLabel: string;
  cancelLabel: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  open,
  title,
  description,
  details,
  confirmLabel,
  cancelLabel,
  variant = 'primary',
  loading = false,
  onCancel,
  onConfirm,
}) => {
  const isDanger = variant === 'danger';

  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-lg">
      <div className="space-y-4">
        <div
          className={`flex items-start gap-3 rounded-lg border p-3.5 text-xs ${
            isDanger
              ? 'border-red-200 bg-red-50/70 text-red-900'
              : 'border-blue-200 bg-blue-50/70 text-slate-800'
          }`}
        >
          {isDanger ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          )}
          <p className="leading-relaxed">{description}</p>
        </div>

        {details && details.length > 0 && (
          <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/60 text-xs">
            {details.map((row) => (
              <div key={`${row.label}-${row.value}`} className="flex flex-col gap-0.5 px-3.5 py-2.5 sm:flex-row sm:justify-between sm:gap-4">
                <dt className="shrink-0 font-medium text-slate-500">{row.label}</dt>
                <dd className="break-words font-medium text-slate-900 sm:text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={`min-h-[44px] rounded-lg px-4 text-xs font-medium text-white disabled:opacity-60 ${
              isDanger ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};
