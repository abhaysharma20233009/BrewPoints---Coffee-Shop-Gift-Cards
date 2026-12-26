
import {
  AlertTriangle,
  CheckCircle2,
  Gift,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
  ArrowRight,
} from "lucide-react";
import { formatInr } from "../config";
import type { GiftCardPreviewResponse, StoreCart } from "../types";

interface GiftCardPanelProps {
  cart: StoreCart;
  codeInput: string;
  onCodeInputChange: (value: string) => void;
  appliedCode: string | null;
  preview: GiftCardPreviewResponse | null;
  loading: boolean;
  error: string | null;
  removalNotice: string | null;
  onApply: () => void;
  onRemoveCard: () => void;
  onRemoveIneligibleItem: (lineItemId: string) => void;
}

export function GiftCardPanel({
  cart,
  codeInput,
  onCodeInputChange,
  appliedCode,
  preview,
  loading,
  error,
  removalNotice,
  onApply,
  onRemoveCard,
  onRemoveIneligibleItem,
}: GiftCardPanelProps) {
  const hasItems = cart.items.length > 0;
  const cartIneligible = hasItems && !cart.giftCardEligible;

  return (
    <section className="overflow-hidden rounded-2xl border border-oat-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-oat-200 bg-gradient-to-r from-oat-50 to-white px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-espresso-900 text-crema-400 shadow-sm">
            <Gift className="h-5 w-5" />
          </div>

          <div className="min-w-0">
            <h4 className="text-sm font-extrabold tracking-tight text-espresso-950">
              Digital Gift Card
            </h4>
            <p className="mt-0.5 text-[10px] font-medium text-espresso-600">
              A little extra in every order
            </p>
          </div>
        </div>

        <span className="shrink-0 rounded-full border border-oat-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-espresso-600">
          One per order
        </span>
      </div>

      <div className="space-y-3 p-4">
        {/* Removal notice */}
        {removalNotice && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>{removalNotice}</p>
          </div>
        )}

        {/* Eligibility warning */}
        {cartIneligible && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 p-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />

              <div className="min-w-0">
                <p className="text-xs font-bold text-amber-950">
                  Some items aren't eligible
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-amber-900">
                  {cart.ineligibilityMessage ||
                    "Remove ineligible items to apply a gift card, or pay normally without one."}
                </p>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {cart.ineligibleItems.map((item) => (
                <div
                  key={item.lineItemId}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3 py-2"
                >
                  <span className="min-w-0 truncate text-xs font-semibold text-espresso-900">
                    {item.title}
                  </span>

                  <button
                    type="button"
                    onClick={() => onRemoveIneligibleItem(item.lineItemId)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Gift card input */}
        {!appliedCode ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onApply();
            }}
            className="space-y-2.5"
          >
            <label
              htmlFor="gift-card-code"
              className="block text-xs font-bold text-espresso-800"
            >
              Have a gift card?
            </label>

            <div className="flex gap-2">
              <input
                id="gift-card-code"
                type="text"
                value={codeInput}
                onChange={(e) => onCodeInputChange(e.target.value)}
                placeholder="Enter your card code"
                disabled={!hasItems || loading}
                autoComplete="off"
                className="h-11 min-w-0 flex-1 rounded-xl border border-oat-300 bg-oat-50 px-3 text-sm font-mono uppercase tracking-wider text-espresso-950 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-espresso-500/70 transition focus:border-crema-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-crema-500/20 disabled:cursor-not-allowed disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={!hasItems || loading || !codeInput.trim()}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-espresso-900 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-espresso-800 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-oat-200 disabled:text-espresso-500 disabled:shadow-none"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Applying</span>
                  </>
                ) : (
                  <>
                    Apply
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>

            <p className="flex items-center gap-1.5 text-[10px] text-espresso-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
              Your gift card is only previewed. No funds are deducted yet.
            </p>
          </form>
        ) : (
          /* Applied gift card */
          <div className="space-y-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100">
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-emerald-950">
                      Gift card applied
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] font-semibold tracking-wider text-emerald-800">
                      {preview?.codeMasked || "****"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onRemoveCard}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-800 transition hover:bg-emerald-100"
                  aria-label="Remove gift card"
                  title="Remove gift card"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mt-2 border-t border-emerald-200/70 pt-2 text-[10px] leading-relaxed text-emerald-800">
                Preview applied successfully. The actual deduction happens during checkout.
              </p>
            </div>

            {preview && (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-oat-200 bg-oat-50 p-3">
                  <p className="text-[10px] font-semibold text-espresso-600">
                    Available balance
                  </p>
                  <p className="mt-1 text-base font-extrabold text-espresso-950 tabular-nums">
                    {formatInr(preview.availableBalance)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <p className="text-[10px] font-semibold text-emerald-800">
                    After this order
                  </p>
                  <p className="mt-1 text-base font-extrabold text-emerald-800 tabular-nums">
                    {formatInr(preview.projectedCardBalance)}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            <p className="leading-relaxed">{error}</p>
          </div>
        )}
      </div>
    </section>
  );
}
