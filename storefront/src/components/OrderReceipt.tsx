
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Gift,
  Receipt,
  ShieldCheck,
  X,
  Coffee,
} from "lucide-react";
import { formatInr } from "../config";
import type { CheckoutReceipt } from "../types";

interface OrderReceiptProps {
  receipt: CheckoutReceipt;
  onClose: () => void;
}

export function OrderReceipt({ receipt, onClose }: OrderReceiptProps) {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-espresso-950/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="my-auto w-full max-w-md overflow-hidden rounded-[1.75rem] border border-oat-200 bg-white shadow-[0_24px_80px_rgba(0,0,0,0.25)]">
        {/* Confirmation header */}
        <div className="relative overflow-hidden bg-espresso-950 px-6 pb-7 pt-7 text-white">
          <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full border border-crema-400/10" />
          <div className="pointer-events-none absolute -right-5 -top-9 h-32 w-32 rounded-full border border-crema-400/10" />
          <div className="pointer-events-none absolute -bottom-16 left-20 h-40 w-40 rounded-full bg-crema-500/10 blur-3xl" />

          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-emerald-300/20 bg-emerald-400/15 text-emerald-300">
                <CheckCircle2 className="h-7 w-7" strokeWidth={2} />
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-crema-400">
                  BrewPoints checkout
                </p>
                <h2
                  id="receipt-title"
                  className="mt-1 text-xl font-extrabold tracking-tight text-white"
                >
                  Order confirmed!
                </h2>
                <p className="mt-1 text-xs text-oat-200/75">
                  Your order has been successfully placed.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-oat-200 transition hover:bg-white/10 hover:text-white active:scale-95"
              aria-label="Close receipt"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="relative mt-6 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.17em] text-oat-200/60">
                Order reference
              </p>
              <p className="mt-1 font-mono text-sm font-bold tracking-wide text-crema-300">
                #{receipt.orderDisplayId}
              </p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-crema-400/10 text-crema-400">
              <Receipt className="h-5 w-5" />
            </div>
          </div>
        </div>

        {/* Receipt body */}
        <div className="space-y-5 p-5 sm:p-6">
          {receipt.replayed && (
            <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-sky-900">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100">
                <AlertCircle className="h-4 w-4 text-sky-700" />
              </span>
              <div>
                <p className="text-xs font-bold">Original receipt recovered</p>
                <p className="mt-1 text-[11px] leading-relaxed text-sky-800">
                  Duplicate submission detected. This is your original
                  receipt, and no additional charge was made.
                </p>
              </div>
            </div>
          )}

          {/* Payment breakdown */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-crema-700">
                  Payment summary
                </p>
                <h3 className="mt-1 text-base font-extrabold text-espresso-950">
                  Where your payment went
                </h3>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-oat-100 text-espresso-700">
                <CreditCard className="h-4 w-4" />
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-oat-200 bg-oat-50/70">
              <div className="space-y-4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-espresso-600 shadow-sm">
                      <Receipt className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-medium text-espresso-700">
                      Order subtotal
                    </span>
                  </div>
                  <span className="text-sm font-bold text-espresso-950 tabular-nums">
                    {formatInr(receipt.subtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                      <Gift className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-emerald-800">
                        Paid by gift card
                      </p>
                      {receipt.maskedGiftCardCode && (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-emerald-700">
                          {receipt.maskedGiftCardCode}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-emerald-800 tabular-nums">
                    {formatInr(receipt.amountPaidByCard)}
                  </span>
                </div>
              </div>

              <div className="border-t border-dashed border-oat-300 px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-espresso-600 shadow-sm">
                      <CreditCard className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-espresso-800">
                        Paid separately
                      </p>
                      <p className="text-[10px] text-espresso-500">
                        Simulated payment
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-extrabold text-espresso-950 tabular-nums">
                    {formatInr(receipt.amountPaidSeparately)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Updated gift card balance */}
          {receipt.updatedCardBalance !== null && (
            <div className="relative overflow-hidden rounded-2xl border border-crema-200 bg-crema-50 p-4">
              <div className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-crema-200/50 blur-2xl" />

              <div className="relative flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-crema-700 shadow-sm">
                    <Gift className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-espresso-600">
                      Still yours to enjoy
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-espresso-900">
                      Updated gift card balance
                    </p>
                  </div>
                </div>

                <span className="shrink-0 text-lg font-extrabold tracking-tight text-espresso-950 tabular-nums sm:text-xl">
                  {formatInr(receipt.updatedCardBalance)}
                </span>
              </div>
            </div>
          )}

          {/* Security note */}
          <div className="flex items-start justify-center gap-2 px-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-espresso-500" />
            <p className="text-center text-[10px] leading-relaxed text-espresso-500">
              Your gift card is protected. Full gift card codes are never
              displayed on receipts.
            </p>
          </div>

          {/* Close receipt */}
          <button
            type="button"
            onClick={onClose}
            className="group flex w-full items-center justify-center gap-2 rounded-xl bg-espresso-950 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-espresso-950/10 transition duration-200 hover:-translate-y-0.5 hover:bg-espresso-800 hover:shadow-lg active:translate-y-0 active:scale-[0.98]"
          >
            <Coffee className="h-4 w-4 text-crema-400 transition-transform group-hover:-rotate-6" />
            Start a new order
          </button>
        </div>
      </div>
    </div>
  );
}
