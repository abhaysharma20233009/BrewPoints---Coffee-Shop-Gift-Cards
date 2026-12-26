
import {
  AlertTriangle,
  Ban,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  ShieldCheck,
  Coffee,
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
  const canConfirmWithCard =
    hasItems &&
    !!appliedCode &&
    !!preview?.valid &&
    !!cart?.giftCardEligible;

  const checkoutDisabled =
    !hasItems ||
    cartMutating ||
    giftCardLoading ||
    checkoutLoading ||
    (!!appliedCode && !canConfirmWithCard && !canPayNormally);

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 text-espresso-950">

      {/* Cart Items */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 scrollbar-thin">

        {!hasItems ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-dashed border-oat-300 bg-gradient-to-b from-oat-50 to-white px-6 py-12 text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-crema-100 shadow-inner">
              <ShoppingBag className="h-7 w-7 text-espresso-800" />
            </div>

            <h3 className="font-serif text-xl font-semibold text-espresso-950">
              Your basket is waiting
            </h3>

            <p className="mt-2 max-w-[230px] text-sm leading-relaxed text-espresso-600">
              Discover something delicious. Your next favourite coffee is just a click away.
            </p>

            <div className="mt-5 flex items-center gap-2 text-xs font-medium text-crema-600">
              <Coffee className="h-4 w-4" />
              <span>Freshly made, just for you</span>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-espresso-500">
                  Your selection
                </p>
                <p className="mt-1 text-sm text-espresso-700">
                  {items.length} {items.length === 1 ? "item" : "items"} in your basket
                </p>
              </div>

              <span className="rounded-full bg-crema-100 px-3 py-1 text-xs font-semibold text-espresso-800">
                {cart?.itemCount ?? 0} total
              </span>
            </div>

            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.lineItemId}
                  className={`group rounded-2xl border p-4 transition-all duration-200 hover:shadow-md ${
                    item.acceptsGiftCards
                      ? "border-oat-200 bg-white hover:border-crema-300"
                      : "border-amber-200 bg-amber-50/50 hover:border-amber-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="truncate text-sm font-semibold text-espresso-950">
                          {item.title}
                        </h4>

                        {!item.acceptsGiftCards && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-900">
                            <Ban className="h-3 w-3" />
                            Gift card excluded
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs text-espresso-600">
                        {formatInr(item.unitPrice)} per item
                        {item.sku ? ` · ${item.sku}` : ""}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.lineItemId)}
                      disabled={cartMutating}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-espresso-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={`Remove ${item.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-oat-100 pt-3">
                    <div className="inline-flex items-center gap-1 rounded-full border border-oat-200 bg-oat-50 p-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(item.lineItemId, item.quantity - 1)
                        }
                        disabled={cartMutating}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-espresso-700 transition hover:bg-white hover:shadow-sm disabled:opacity-40"
                        aria-label={`Decrease quantity of ${item.title}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>

                      <span className="min-w-7 text-center text-xs font-bold tabular-nums text-espresso-950">
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantity(item.lineItemId, item.quantity + 1)
                        }
                        disabled={
                          cartMutating || item.quantity >= item.stockQuantity
                        }
                        className="flex h-7 w-7 items-center justify-center rounded-full text-espresso-700 transition hover:bg-white hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Increase quantity of ${item.title}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-bold tabular-nums text-espresso-950">
                      {formatInr(item.lineTotal)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Cart Error */}
        {cartError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-100">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </div>
            <div>
              <p className="font-semibold">Cart update unsuccessful</p>
              <p className="mt-1 text-xs leading-relaxed">{cartError}</p>
            </div>
          </div>
        )}

        {/* Gift Card Section */}
        {cart && (
          <div className="pt-1">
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
          </div>
        )}
      </div>

      {/* Order Summary and Checkout */}
      <div className="shrink-0 space-y-4 border-t border-oat-200 pt-5">

        <div className="flex items-center justify-between">
          <h3 className="font-serif text-lg font-semibold text-espresso-950">
            Order summary
          </h3>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-espresso-500">
            INR
          </span>
        </div>

        <div className="space-y-3 rounded-2xl bg-oat-50/80 p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-espresso-600">Subtotal</span>
            <span className="font-semibold tabular-nums text-espresso-950">
              {formatInr(subtotal)}
            </span>
          </div>

          {appliedCode && preview && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-emerald-700">Covered by Gift Card</span>
              <span className="font-semibold tabular-nums text-emerald-700">
                -{formatInr(amountCoveredByCard)}
              </span>
            </div>
          )}

          <div className="border-t border-dashed border-oat-300 pt-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-espresso-950">
                  Amount still due
                </p>
                <p className="mt-0.5 text-[11px] text-espresso-500">
                  Final amount payable
                </p>
              </div>

              <span className="font-serif text-2xl font-bold tabular-nums text-espresso-950">
                {formatInr(amountStillDue)}
              </span>
            </div>
          </div>
        </div>

        {/* Checkout Error */}
        {checkoutError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />

            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold">Checkout could not be completed</p>
              <p className="leading-relaxed">{checkoutError}</p>

              {appliedCode && (
                <button
                  type="button"
                  onClick={onRemoveGiftCard}
                  className="font-semibold text-rose-800 underline underline-offset-2 transition hover:text-rose-950"
                >
                  Remove gift card and continue
                </button>
              )}
            </div>
          </div>
        )}

        {/* Checkout Button */}
        <button
          type="button"
          onClick={onCheckout}
          disabled={checkoutDisabled}
          className="group flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-full bg-espresso-900 px-5 py-4 text-sm font-semibold text-white shadow-lg shadow-espresso-900/15 transition-all duration-200 hover:-translate-y-0.5 hover:bg-espresso-800 hover:shadow-xl hover:shadow-espresso-900/20 active:translate-y-0 active:scale-[0.99] disabled:cursor-not-allowed disabled:translate-y-0 disabled:bg-oat-200 disabled:text-espresso-500 disabled:shadow-none"
        >
          {checkoutLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Verifying &amp; Completing Order…</span>
            </>
          ) : (
            <>
              <CreditCard className="h-4 w-4 text-crema-400 transition group-hover:text-white" />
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

        <div className="flex items-center justify-center gap-2 px-2">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <p className="text-center text-[10px] leading-relaxed text-espresso-500">
            Gift-card eligibility, expiry and stock are re-verified securely on the server.
            Remainder payment is simulated for demo.
          </p>
        </div>
      </div>
    </div>
  );
}
