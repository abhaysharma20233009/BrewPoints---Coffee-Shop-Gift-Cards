import { AlertTriangle, CheckCircle2, Gift, Loader2, Trash2, X } from "lucide-react";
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
    <div className="rounded-xl border border-oat-200 bg-oat-50 p-4">
      <div className="mb-2.5 flex items-center gap-2">
        <Gift className="h-4 w-4 text-crema-500" />
        <h4 className="text-sm font-semibold text-espresso-900">Digital Gift Card</h4>
        <span className="ml-auto text-[11px] font-medium text-espresso-600">
          One card per order
        </span>
      </div>

      {removalNotice && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p>{removalNotice}</p>
        </div>
      )}

      {cartIneligible && (
        <div
          role="alert"
          className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-semibold">Cart ineligible for gift cards</p>
              <p className="mt-0.5 leading-relaxed">
                {cart.ineligibilityMessage ||
                  "Remove ineligible items to apply a gift card, or pay normally without one."}
              </p>
            </div>
          </div>

          <div className="mt-2.5 space-y-1.5">
            {cart.ineligibleItems.map((item) => (
              <div
                key={item.lineItemId}
                className="flex items-center justify-between rounded-md bg-white/80 px-2.5 py-1.5 ring-1 ring-amber-200"
              >
                <span className="font-medium text-espresso-900">{item.title}</span>
                <button
                  type="button"
                  onClick={() => onRemoveIneligibleItem(item.lineItemId)}
                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!appliedCode ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApply();
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={codeInput}
            onChange={(e) => onCodeInputChange(e.target.value)}
            placeholder="Enter gift card code"
            disabled={!hasItems || loading}
            className="min-w-0 flex-1 rounded-lg border border-oat-300 bg-white px-3 py-2 font-mono text-sm uppercase tracking-wider text-espresso-900 placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-espresso-600/60 focus:border-crema-500 focus:outline-none focus:ring-2 focus:ring-crema-500/20 disabled:cursor-not-allowed disabled:bg-oat-100"
          />
          <button
            type="submit"
            disabled={!hasItems || loading || !codeInput.trim()}
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-espresso-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-espresso-800 disabled:cursor-not-allowed disabled:bg-oat-200 disabled:text-espresso-600"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              <div>
                <p className="font-mono text-xs font-semibold text-emerald-950">
                  {preview?.codeMasked || "****"}
                </p>
                <p className="text-[11px] text-emerald-800">Preview applied (no funds deducted yet)</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRemoveCard}
              className="rounded-md p-1 text-emerald-800 transition hover:bg-emerald-100"
              aria-label="Remove gift card"
              title="Remove gift card"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {preview && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-white p-2.5 ring-1 ring-oat-200">
                <div className="text-espresso-600">Card Balance</div>
                <div className="mt-0.5 text-sm font-bold text-espresso-950 tabular-nums">
                  {formatInr(preview.availableBalance)}
                </div>
              </div>
              <div className="rounded-lg bg-white p-2.5 ring-1 ring-oat-200">
                <div className="text-espresso-600">Projected Balance</div>
                <div className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                  {formatInr(preview.projectedCardBalance)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-2.5 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
          <p className="leading-relaxed">{error}</p>
        </div>
      )}
    </div>
  );
}
