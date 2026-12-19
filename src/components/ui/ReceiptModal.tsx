import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { useShopStore } from '../../context/ShopStoreContext';
import { getPaymentMethodLabel } from '../../i18n/translations';
import type { CreditPayment, Sale } from '../../types/shop';
import { formatCustomerName, formatDateShort, formatETB, formatTimeShort } from '../../utils/formatters';
import { BrandLogo } from './BrandLogo';

export type ReceiptPayload =
  | { kind: 'sale'; sale: Sale }
  | { kind: 'credit_payment'; payment: CreditPayment; customerName: string; customerPhone?: string; remainingDebt?: number };

interface ReceiptModalProps {
  receipt: ReceiptPayload | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ receipt, onClose }) => {
  const { language, settings, branches } = useShopStore();
  const isAm = language === 'am';

  useEffect(() => {
    if (!receipt) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const branchId = receipt.kind === 'sale' ? receipt.sale.branchId : receipt.payment.branchId;
  const branch = branches.find((b) => b.id === branchId);

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div
      className="ab-receipt-overlay fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isAm ? 'ደረሰኝ' : 'Receipt'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ab-receipt-card flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-xl">
        {/* Top action bar (hidden on print) */}
        <div className="ab-no-print flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            {receipt.kind === 'sale'
              ? isAm
                ? 'የሽያጭ ደረሰኝ'
                : 'Sales Receipt'
              : isAm
              ? 'የብድር ክፍያ ደረሰኝ'
              : 'Payment Receipt'}
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              {isAm ? 'ፕሪንት' : 'Print'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isAm ? 'ዝጋ' : 'Close'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable receipt body */}
        <div className="overflow-y-auto px-5 py-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-slate-900">
          <div className="flex flex-col items-center border-b border-dashed border-slate-300 pb-4 text-center">
            <BrandLogo
              variant="badge"
              alt={settings.shopName}
              className="mb-2 h-14 w-14 rounded-lg object-contain"
            />
            <h3 className="font-display text-base font-bold text-slate-900">{settings.shopName}</h3>
            {branch && (
              <p className="text-[11px] text-slate-600">
                {branch.name} · {branch.address}, {branch.city}
              </p>
            )}
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
              {settings.phone && <span>{settings.phone}</span>}
              {settings.tinNumber && (
                <span className="font-mono">TIN: {settings.tinNumber}</span>
              )}
            </div>
          </div>

          {receipt.kind === 'sale' ? (
            <>
              <div className="space-y-1 border-b border-dashed border-slate-300 py-3 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'የደረሰኝ ቁጥር' : 'Invoice #'}</span>
                  <span className="font-mono font-semibold text-slate-900">{receipt.sale.invoiceNumber}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'ቀን' : 'Date'}</span>
                  <span className="font-mono text-slate-800">
                    {formatDateShort(receipt.sale.date, language)} · {formatTimeShort(receipt.sale.date)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'ደንበኛ' : 'Customer'}</span>
                  <span className="font-medium text-slate-900">
                    {formatCustomerName(receipt.sale.customerName, language)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'ሻጭ' : 'Cashier'}</span>
                  <span className="text-slate-800">{receipt.sale.cashierName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'የክፍያ ዘዴ' : 'Payment'}</span>
                  <span className="font-medium text-slate-900">
                    {getPaymentMethodLabel(receipt.sale.paymentMethod, language)}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border-b border-dashed border-slate-300 py-2">
                {receipt.sale.items.map((item, idx) => (
                  <div key={`${item.productId}-${item.imeiUnitId ?? idx}`} className="py-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900">{item.productName}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {item.quantity} × {formatETB(item.unitPrice, language)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums">
                        {formatETB(item.unitPrice * item.quantity, language)}
                      </span>
                    </div>
                    {item.imei1 && (
                      <p className="mt-0.5 break-all font-mono text-[10px] text-slate-600">
                        IMEI 1: {item.imei1}
                        {item.imei2 ? ` · IMEI 2: ${item.imei2}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 border-b border-dashed border-slate-300 py-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>{isAm ? 'ንዑስ ድምር' : 'Subtotal'}</span>
                  <span className="font-mono tabular-nums">{formatETB(receipt.sale.subtotal, language)}</span>
                </div>
                {receipt.sale.discount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{isAm ? 'ቅናሽ' : 'Discount'}</span>
                    <span className="font-mono tabular-nums">−{formatETB(receipt.sale.discount, language)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-100 pt-1.5 text-sm font-bold text-slate-900">
                  <span>{isAm ? 'ጠቅላላ' : 'Total'}</span>
                  <span className="font-mono tabular-nums">{formatETB(receipt.sale.total, language)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>{isAm ? 'የተከፈለ' : 'Paid'}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatETB(receipt.sale.paidAmount, language)}
                  </span>
                </div>
                {receipt.sale.debtAmount > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>{isAm ? 'ቀሪ ዕዳ' : 'Balance Due'}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatETB(receipt.sale.debtAmount, language)}
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-2.5 border-b border-dashed border-slate-300 py-4 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{isAm ? 'የክፍያ መለያ' : 'Receipt ID'}</span>
                <span className="font-mono font-semibold text-slate-900">{receipt.payment.id}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{isAm ? 'ቀን' : 'Date'}</span>
                <span className="font-mono text-slate-800">
                  {formatDateShort(receipt.payment.date, language)} · {formatTimeShort(receipt.payment.date)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{isAm ? 'ደንበኛ' : 'Customer'}</span>
                <span className="font-medium text-slate-900">{receipt.customerName}</span>
              </div>
              {receipt.customerPhone && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'ስልክ' : 'Phone'}</span>
                  <span className="font-mono text-slate-800">{receipt.customerPhone}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{isAm ? 'የክፍያ ዘዴ' : 'Payment Method'}</span>
                <span className="font-medium text-slate-900">
                  {getPaymentMethodLabel(receipt.payment.method, language)}
                </span>
              </div>
              {receipt.payment.note && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{isAm ? 'ማስታወሻ' : 'Note'}</span>
                  <span className="text-right text-slate-800">{receipt.payment.note}</span>
                </div>
              )}
              <div className="mt-2 flex justify-between border-t border-slate-200 pt-2.5 text-sm font-bold text-emerald-700">
                <span>{isAm ? 'የተከፈለ መጠን' : 'Amount Paid'}</span>
                <span className="font-mono tabular-nums">{formatETB(receipt.payment.amount, language)}</span>
              </div>
              {typeof receipt.remainingDebt === 'number' && (
                <div className="flex justify-between text-xs text-slate-600">
                  <span>{isAm ? 'ቀሪ የብድር ዕዳ' : 'Remaining Balance'}</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatETB(receipt.remainingDebt, language)}
                  </span>
                </div>
              )}
            </div>
          )}

          <p className="pt-4 text-center text-[11px] text-slate-500">
            {isAm ? 'ስለ ግዥዎ እናመሰግናለን!' : 'Thank you for your business!'}
          </p>
        </div>
      </div>
    </div>
  );
};
