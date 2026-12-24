import {
  AlertTriangle,
  Ban,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { formatInr } from "../config";
import type { GiftCardPreviewResponse, StoreCart } from "../types";
import { GiftCardPanel } from "./GiftCardPanel";

interface CartContentProps {
  cart: StoreCart | null;
  cartMutating: boolean;
  cartError: string | null;
  onUpdateQuantity: (lineItemId: string, quantity: number) => void;
  onRemoveItem: (lineItemId: string) => void;
  codeInput: string;
  onCodeInputChange: (value: string) => void;
  appliedCode: string | null;
  preview: GiftCardPreviewResponse | null;
  giftCardLoading: boolean;
  giftCardError: string | null;
  removalNotice: string | null;
  onApplyGiftCard: () => void;
  onRemoveGiftCard: () => void;
  checkoutLoading: boolean;
  checkoutError: string | null;
  onCheckout: () => void;
}

export function CartContent({
  cart,
  cartMutating,
  cartError,
  onUpdateQuantity,
  onRemoveItem,
  codeInput,
  onCodeInputChange,
  appliedCode,
  preview,
  giftCardLoading,
  giftCardError,
  removalNotice,
  onApplyGiftCard,
  onRemoveGiftCard,
  checkoutLoading,
  checkoutError,
  onCheckout,
}: CartContentProps) {
  const items = cart?.items ?? [];
  const hasItems = items.length > 0;

  // All monetary figures come directly from server responses — zero client-side balance math!
  const subtotal = preview ? preview.subtotal : cart?.subtotal ?? 0;
  const amountCoveredByCard = preview ? preview.amountCoveredByCard : 0;
  const amountStillDue = preview ? preview.amountStillDue : cart?.subtotal ?? 0;

  const canPayNormally = hasItems && !appliedCode;
  const canConfirmWithCard = hasItems && !!appliedCode && !!preview?.valid && !!cart?.giftCardEligible;
  const checkoutDisabled =
    !hasItems ||
    cartMutating ||
    giftCardLoading ||
    checkoutLoading ||
    (!!appliedCode && !canConfirmWithCard && !canPayNormally);

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
        {!hasItems ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-oat-300 bg-oat-50/70 px-6 py-10 text-center">
            <ShoppingBag className="mb-3 h-8 w-8 text-espresso-600/50" />
            <p className="text-sm font-semibold text-espresso-800">Your cart is empty</p>
            <p className="mt-1 text-xs text-espresso-600">
              Add freshly brewed drinks or pastries from the menu to get started.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.lineItemId}
              className={`rounded-xl border bg-white p-3.5 transition ${
                item.acceptsGiftCards ? "border-oat-200" : "border-amber-300 bg-amber-50/40"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="truncate text-sm font-semibold text-espresso-950">
                      {item.title}
                    </h4>
                    {!item.acceptsGiftCards && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                        <Ban className="h-2.5 w-2.5" />
                        No gift cards
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-espresso-600 tabular-nums">
                    {formatInr(item.unitPrice)} each
                    {item.sku ? ` · ${item.sku}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onRemoveItem(item.lineItemId)}
                  disabled={cartMutating}
                  className="rounded-lg p-1.5 text-espresso-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                  aria-label={`Remove ${item.title}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex items-center justify-between">
                <div className="inline-flex items-center rounded-lg border border-oat-200 bg-oat-50">
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.lineItemId, item.quantity - 1)}
                    disabled={cartMutating}
                    className="p-1.5 text-espresso-800 transition hover:bg-oat-200 disabled:opacity-40"
                    aria-label={`Decrease quantity of ${item.title}`}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-8 text-center text-xs font-bold text-espresso-950 tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateQuantity(item.lineItemId, item.quantity + 1)}
                    disabled={cartMutating || item.quantity >= item.stockQuantity}
                    className="p-1.5 text-espresso-800 transition hover:bg-oat-200 disabled:opacity-40"
                    aria-label={`Increase quantity of ${item.title}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="text-sm font-bold text-espresso-950 tabular-nums">
                  {formatInr(item.lineTotal)}
                </span>
              </div>
            </div>
          ))
        )}

        {cartError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <p>{cartError}</p>
          </div>
        )}

        {cart && (
          <GiftCardPanel
            cart={cart}
            codeInput={codeInput}
            onCodeInputChange={onCodeInputChange}
            appliedCode={appliedCode}
            preview={preview}
            loading={giftCardLoading}
            error={giftCardError}
            removalNotice={removalNotice}
            onApply={onApplyGiftCard}
            onRemoveCard={onRemoveGiftCard}
            onRemoveIneligibleItem={onRemoveItem}
          />
        )}
      </div>

      {/* Totals & Simulated Payment Action */}
      <div className="space-y-3 border-t border-oat-200 pt-4">
        <div className="space-y-1.5 text-sm">
          <div className="flex justify-between text-espresso-700">
            <span>Subtotal</span>
            <span className="font-semibold text-espresso-950 tabular-nums">
              {formatInr(subtotal)}
            </span>
          </div>

          {appliedCode && preview && (
            <div className="flex justify-between text-emerald-700">
              <span>Covered by Gift Card</span>
              <span className="font-semibold tabular-nums">
                -{formatInr(amountCoveredByCard)}
              </span>
            </div>
          )}

          <div className="flex justify-between border-t border-oat-200 pt-2 text-base font-bold text-espresso-950">
            <span>Amount Still Due</span>
            <span className="tabular-nums">{formatInr(amountStillDue)}</span>
          </div>
        </div>

        {checkoutError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div className="space-y-1.5">
              <p className="font-semibold">Checkout stopped</p>
              <p className="leading-relaxed">{checkoutError}</p>
              {appliedCode && (
                <button
                  type="button"
                  onClick={onRemoveGiftCard}
                  className="font-semibold text-rose-800 underline hover:text-rose-950"
                >
                  Remove gift card and continue
                </button>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onCheckout}
          disabled={checkoutDisabled}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-espresso-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-espresso-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-oat-200 disabled:text-espresso-600"
        >
          {checkoutLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Verifying &amp; Completing Order…</span>
            </>
          ) : (
            <>
              <CreditCard className="h-4 w-4 text-crema-400" />
              <span>
                {!hasItems
                  ? "Add Items to Checkout"
                  : amountStillDue === 0 && appliedCode
                  ? "Confirm Order with Gift Card"
                  : `Pay ${formatInr(amountStillDue)} & Place Order`}
              </span>
            </>
          )}
        </button>

        <p className="text-center text-[11px] text-espresso-600">
          Remainder payment is simulated for demo · Eligibility, expiry &amp; stock are re-verified on server
        </p>
      </div>
    </div>
  );
}
