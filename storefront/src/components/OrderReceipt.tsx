import { AlertCircle, CheckCircle2, CreditCard, Gift, Receipt, X } from "lucide-react";
import { formatInr } from "../config";
import type { CheckoutReceipt } from "../types";

interface OrderReceiptProps {
  receipt: CheckoutReceipt;
  onClose: () => void;
}

export function OrderReceipt({ receipt, onClose }: OrderReceiptProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-espresso-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-oat-200 bg-white shadow-2xl">
        <div className="bg-espresso-900 px-6 py-5 text-white">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 id="receipt-title" className="text-xl font-bold">
                  Order Confirmed
                </h2>
                <p className="text-xs text-crema-100/80">
                  Reference #{receipt.orderDisplayId}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-crema-100/80 transition hover:bg-white/10 hover:text-white"
              aria-label="Close receipt"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-4 p-6">
          {receipt.replayed && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-sky-600" />
              <span>Duplicate submission detected — showing original receipt. No extra charge was made.</span>
            </div>
          )}

          <div className="space-y-2.5 rounded-xl border border-oat-200 bg-oat-50 p-4 text-sm">
            <div className="flex items-center justify-between text-espresso-700">
              <span className="inline-flex items-center gap-1.5">
                <Receipt className="h-4 w-4 text-espresso-600" />
                Order Subtotal
              </span>
              <span className="font-semibold text-espresso-950 tabular-nums">
                {formatInr(receipt.subtotal)}
              </span>
            </div>

            <div className="flex items-center justify-between text-emerald-800">
              <span className="inline-flex items-center gap-1.5">
                <Gift className="h-4 w-4 text-emerald-600" />
                Paid by Gift Card
                {receipt.maskedGiftCardCode && (
                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                    {receipt.maskedGiftCardCode}
                  </span>
                )}
              </span>
              <span className="font-bold tabular-nums">
                {formatInr(receipt.amountPaidByCard)}
              </span>
            </div>

            <div className="flex items-center justify-between border-t border-oat-200 pt-2.5 text-espresso-800">
              <span className="inline-flex items-center gap-1.5">
                <CreditCard className="h-4 w-4 text-espresso-600" />
                Paid Separately (Simulated)
              </span>
              <span className="font-bold text-espresso-950 tabular-nums">
                {formatInr(receipt.amountPaidSeparately)}
              </span>
            </div>
          </div>

          {receipt.updatedCardBalance !== null && (
            <div className="flex items-center justify-between rounded-xl border border-crema-100 bg-crema-50 px-4 py-3 text-sm">
              <span className="font-medium text-espresso-800">
                Updated Gift Card Balance
              </span>
              <span className="text-lg font-bold text-espresso-950 tabular-nums">
                {formatInr(receipt.updatedCardBalance)}
              </span>
            </div>
          )}

          <p className="text-center text-[11px] text-espresso-600">
            For security, full gift card codes are never displayed on receipts.
          </p>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-espresso-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-espresso-800"
          >
            Start New Order
          </button>
        </div>
      </div>
    </div>
  );
}
