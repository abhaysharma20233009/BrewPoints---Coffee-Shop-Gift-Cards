
import { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Gift,
  RefreshCw,
  ShoppingBag,
  X,
  Coffee,
} from "lucide-react";
import { CartContent } from "./components/CartContent";
import { Header } from "./components/Header";
import { OrderReceipt } from "./components/OrderReceipt";
import { ProductCard } from "./components/ProductCard";
import { useCart } from "./hooks/useCart";
import { useCatalogSync } from "./hooks/useCatalogSync";
import { useGiftCard } from "./hooks/useGiftCard";
import { brewpointsApi, StorefrontApiError } from "./services/api";
import type {
  CheckoutReceipt,
  RealtimeProductEvent,
  StoreProduct,
} from "./types";

function generateIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `bp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function App() {
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CheckoutReceipt | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Keeps the active idempotency key stable across accidental double-clicks.
  const idempotencyKeyRef = useRef<string | null>(null);

  const cartState = useCart();
  const giftCard = useGiftCard();

  const showToast = useCallback((message: string) => {
    setToastMessage(message);

    window.setTimeout(() => {
      setToastMessage((prev) => (prev === message ? null : prev));
    }, 3500);
  }, []);

  /**
   * Fired immediately when Admin creates/updates a product or toggles
   * Accepts gift cards (SSE push or polling fallback).
   */
  const handleRealtimeEvent = useCallback(
    async (event: RealtimeProductEvent) => {
      if (
        event.type === "product.eligibility.changed" &&
        event.productId
      ) {
        const freshCart = await cartState.refreshCart();
        if (!freshCart) return;

        const affectedItem = freshCart.items.find(
          (i) => i.productId === event.productId
        );

        if (affectedItem) {
          if (event.acceptsGiftCards === false && giftCard.appliedCode) {
            giftCard.removeCard(
              `${affectedItem.title} no longer accepts gift cards. Your gift card was removed from the preview and no funds were deducted.`
            );

            showToast(
              `Updated: ${affectedItem.title} no longer accepts gift cards.`
            );
          } else if (giftCard.appliedCode) {
            await giftCard.revalidatePreview(freshCart.id);
          }
        }
      } else if (event.type === "product.catalog.changed") {
        const freshCart = await cartState.refreshCart();

        if (freshCart && giftCard.appliedCode) {
          await giftCard.revalidatePreview(freshCart.id);
        }
      }
    },
    [cartState, giftCard, showToast]
  );

  const catalog = useCatalogSync(handleRealtimeEvent);

  const quantityByVariant = useMemo(() => {
    const map = new Map<string, number>();

    for (const item of cartState.cart?.items ?? []) {
      map.set(item.variantId, item.quantity);
    }

    return map;
  }, [cartState.cart?.items]);

  const invalidateIdempotencyKey = () => {
    idempotencyKeyRef.current = null;
  };

  const handleAddProduct = async (product: StoreProduct) => {
    setCheckoutError(null);
    invalidateIdempotencyKey();

    const updated = await cartState.addItem(product.variantId, 1);
    if (!updated) return;

    if (giftCard.appliedCode) {
      if (!updated.giftCardEligible) {
        giftCard.removeCard(
          updated.ineligibilityMessage ||
            `${product.title} does not accept gift cards. Your gift card was removed from the preview.`
        );
      } else {
        await giftCard.revalidatePreview(updated.id);
      }
    }

    showToast(`Added ${product.title} to your cart`);
  };

  const handleUpdateQuantity = async (
    lineItemId: string,
    quantity: number
  ) => {
    setCheckoutError(null);
    invalidateIdempotencyKey();

    const updated = await cartState.updateQuantity(lineItemId, quantity);
    if (!updated) return;

    if (giftCard.appliedCode) {
      if (updated.items.length === 0) {
        giftCard.removeCard(
          "Your cart is now empty, so the gift card preview was cleared."
        );
      } else if (!updated.giftCardEligible) {
        giftCard.removeCard(
          updated.ineligibilityMessage ||
            "Your cart is no longer eligible for gift cards."
        );
      } else {
        await giftCard.revalidatePreview(updated.id);
      }
    }
  };

  const handleRemoveItem = async (lineItemId: string) => {
    setCheckoutError(null);
    invalidateIdempotencyKey();

    const updated = await cartState.removeItem(lineItemId);
    if (!updated) return;

    if (giftCard.appliedCode) {
      if (updated.items.length === 0) {
        giftCard.removeCard(
          "Your cart is now empty, so the gift card preview was cleared."
        );
      } else if (!updated.giftCardEligible) {
        giftCard.removeCard(
          updated.ineligibilityMessage ||
            "Your cart is no longer eligible for gift cards."
        );
      } else {
        await giftCard.revalidatePreview(updated.id);
      }
    }
  };

  const handleApplyGiftCard = async () => {
    if (!cartState.cart?.id) return;

    setCheckoutError(null);
    invalidateIdempotencyKey();

    await giftCard.applyCode(cartState.cart.id);
  };

  const handleRemoveGiftCard = () => {
    setCheckoutError(null);
    invalidateIdempotencyKey();
    giftCard.removeCard();
  };

  const handleCheckout = async () => {
    if (!cartState.cart?.id) return;

    if (cartState.cart.items.length === 0) {
      setCheckoutError(
        "Your cart is empty. Add at least one item before checking out."
      );
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError(null);

    const idemKey =
      idempotencyKeyRef.current ?? generateIdempotencyKey();

    idempotencyKeyRef.current = idemKey;

    try {
      const { receipt: completed } = await brewpointsApi.checkout(
        cartState.cart.id,
        {
          giftCardCode: giftCard.appliedCode,
          idempotencyKey: idemKey,
        }
      );

      setReceipt(completed);
      setMobileCartOpen(false);
      giftCard.reset();
      invalidateIdempotencyKey();

      await Promise.all([
        cartState.startFreshCart(),
        catalog.refreshProducts(),
      ]);
    } catch (err) {
      invalidateIdempotencyKey();

      if (err instanceof StorefrontApiError) {
        setCheckoutError(err.message);

        if (err.code === "INELIGIBLE_ITEMS") {
          await cartState.refreshCart();
          giftCard.removeCard(err.message);
        }

        if (
          err.code === "INSUFFICIENT_STOCK" ||
          err.code === "PRODUCT_UNAVAILABLE"
        ) {
          await Promise.all([
            catalog.refreshProducts(),
            cartState.refreshCart(),
          ]);
        }
      } else {
        setCheckoutError(
          "Checkout failed unexpectedly. No charges were applied. Please retry."
        );
      }
    } finally {
      setCheckoutLoading(false);
    }
  };

  const cartPanel = (
    <CartContent
      cart={cartState.cart}
      cartMutating={cartState.mutating}
      cartError={cartState.error}
      onUpdateQuantity={handleUpdateQuantity}
      onRemoveItem={handleRemoveItem}
      codeInput={giftCard.codeInput}
      onCodeInputChange={giftCard.setCodeInput}
      appliedCode={giftCard.appliedCode}
      preview={giftCard.preview}
      giftCardLoading={giftCard.loading}
      giftCardError={giftCard.error}
      removalNotice={giftCard.removalNotice}
      onApplyGiftCard={handleApplyGiftCard}
      onRemoveGiftCard={handleRemoveGiftCard}
      checkoutLoading={checkoutLoading}
      checkoutError={checkoutError}
      onCheckout={handleCheckout}
    />
  );

  return (
    <div className="min-h-screen bg-oat-50 text-espresso-950">
      <Header
        itemCount={cartState.cart?.itemCount ?? 0}
        syncStatus={catalog.syncStatus}
        onOpenCart={() => setMobileCartOpen(true)}
      />

      {/* Toast notification */}
      {toastMessage && (
        <div
          className="fixed bottom-5 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-md -translate-x-1/2"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-3 rounded-2xl border border-crema-500/30 bg-espresso-950 px-4 py-3.5 text-sm font-medium text-white shadow-2xl shadow-espresso-950/20">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-400/15">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </span>
            <span className="min-w-0 flex-1">{toastMessage}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 pb-12 pt-5 sm:px-6 sm:pt-8 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12 lg:gap-8">
          {/* Product catalog */}
          <section className="min-w-0 lg:col-span-8">
            {/* Storefront introduction */}
            <div className="relative mb-7 overflow-hidden rounded-[1.75rem] bg-espresso-950 shadow-xl shadow-espresso-950/10">
              <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border border-crema-400/10" />
              <div className="pointer-events-none absolute -right-4 -top-12 h-52 w-52 rounded-full border border-crema-400/10" />
              <div className="pointer-events-none absolute -bottom-28 right-24 h-64 w-64 rounded-full bg-crema-500/10 blur-3xl" />

              <div className="relative flex flex-col justify-between gap-7 p-6 sm:p-8 md:flex-row md:items-end">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-2 rounded-full border border-crema-400/20 bg-crema-400/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.17em] text-crema-300">
                    <Gift className="h-3.5 w-3.5" />
                    Digital gift cards accepted
                  </span>

                  <h2 className="mt-5 max-w-xl text-3xl font-extrabold leading-[1.12] tracking-[-0.045em] text-white sm:text-4xl lg:text-[2.75rem]">
                    Your daily ritual,
                    <span className="block text-crema-400">
                      brewed better.
                    </span>
                  </h2>

                  <p className="mt-4 max-w-lg text-sm leading-7 text-oat-200/80 sm:text-[15px]">
                    Discover your favourites, add them to your order, and pay
                    with your digital gift card. Any unused balance stays ready
                    for your next visit.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-oat-200/75">
                    <span className="inline-flex items-center gap-2">
                      <Coffee className="h-4 w-4 text-crema-400" />
                      Crafted with care
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <Gift className="h-4 w-4 text-crema-400" />
                      Flexible gift balance
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 border-t border-white/10 pt-4 md:flex-col md:items-end md:border-0 md:pt-0">
                  <div className="md:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-crema-400/80">
                      The BrewPoints menu
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      Made for your moment.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void catalog.refreshProducts()}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:border-crema-400/40 hover:bg-white/15 active:scale-[0.97]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh menu
                  </button>
                </div>
              </div>
            </div>

            {/* Catalog heading */}
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-crema-700">
                  Explore the menu
                </p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-espresso-950 sm:text-[1.7rem]">
                  Made for good days.
                </h2>
                <p className="mt-1 text-xs text-espresso-600 sm:text-sm">
                  Find something delicious to make your day.
                </p>
              </div>

              {!catalog.loading && catalog.products.length > 0 && (
                <span className="rounded-full border border-oat-200 bg-white px-3 py-1.5 text-xs font-semibold text-espresso-700">
                  {catalog.products.length} menu items
                </span>
              )}
            </div>

            {/* Catalog error */}
            {catalog.error && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-100">
                  <AlertCircle className="h-5 w-5 text-rose-600" />
                </span>
                <div className="min-w-0">
                  <p className="font-bold">Unable to load menu</p>
                  <p className="mt-1 text-xs leading-relaxed">
                    {catalog.error}
                  </p>
                </div>
              </div>
            )}

            {/* Loading state */}
            {catalog.loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[1, 2, 3, 4].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="overflow-hidden rounded-2xl border border-oat-200 bg-white"
                  >
                    <div className="h-44 animate-pulse bg-oat-200/70 sm:h-48" />
                    <div className="space-y-3 p-5">
                      <div className="h-4 w-28 animate-pulse rounded-full bg-oat-200" />
                      <div className="h-5 w-3/4 animate-pulse rounded bg-oat-200" />
                      <div className="h-3 w-full animate-pulse rounded bg-oat-100" />
                      <div className="h-10 animate-pulse rounded-xl bg-oat-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : catalog.products.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-oat-300 bg-white px-6 py-16 text-center shadow-sm">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-oat-100">
                  <Coffee className="h-8 w-8 text-espresso-500" />
                </div>
                <h3 className="mt-5 text-lg font-bold text-espresso-950">
                  No menu items published yet
                </h3>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-espresso-600">
                  Run the database seed script or publish products in Medusa
                  Admin to bring the menu to life.
                </p>
                <button
                  type="button"
                  onClick={() => void catalog.refreshProducts()}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-espresso-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-espresso-800 active:scale-[0.98]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Try again
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                {catalog.products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantityInCart={
                      quantityByVariant.get(product.variantId) ?? 0
                    }
                    disabled={cartState.mutating || checkoutLoading}
                    justUpdated={
                      catalog.lastUpdatedProductId === product.id
                    }
                    onAdd={handleAddProduct}
                  />
                ))}
              </div>
            )}

            {/* Gift card information */}
            <div className="mt-7 flex items-start gap-3 rounded-2xl border border-oat-200 bg-white p-4 sm:p-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-crema-50">
                <Gift className="h-5 w-5 text-crema-700" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-espresso-950">
                  A little extra in every gift
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-espresso-600 sm:text-sm">
                  Apply an admin-issued gift card at checkout. Eligible items
                  can be covered by your card balance, and any remaining value
                  stays available for another order.
                </p>
              </div>
            </div>
          </section>

          {/* Desktop cart sidebar */}
          <aside className="hidden min-w-0 lg:col-span-4 lg:block">
            <div className="sticky top-24 flex h-[calc(100dvh-7.5rem)] min-h-0 flex-col overflow-hidden rounded-3xl border border-oat-200 bg-white shadow-[0_8px_30px_rgba(54,35,23,0.06)]">
              {/* Cart header */}
              <div className="flex shrink-0 items-center justify-between border-b border-oat-200 bg-oat-50/70 px-5 py-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-espresso-900 text-crema-400">
                    <ShoppingBag className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold tracking-tight text-espresso-950">
                      Your order
                    </h2>
                    <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-espresso-500">
                      Your coffee selection
                    </p>
                  </div>
                </div>

                <span className="flex h-8 min-w-8 items-center justify-center rounded-full bg-crema-100 px-2 text-xs font-extrabold text-espresso-900 tabular-nums">
                  {cartState.cart?.itemCount ?? 0}
                </span>
              </div>

              {/* Constrained cart area: items scroll, checkout stays visible */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4 sm:p-5">
                {cartPanel}
              </div>
            </div>
          </aside>
        </div>

        {/* Footer */}
        <footer className="mt-12 border-t border-oat-200 pt-5">
          <div className="flex flex-col items-center justify-between gap-2 text-center sm:flex-row sm:text-left">
            <div className="flex items-center gap-2">
              <Coffee className="h-4 w-4 text-crema-700" />
              <span className="text-xs font-bold tracking-tight text-espresso-800">
                BrewPoints
              </span>
            </div>
            <p className="text-[10px] font-medium text-espresso-500">
              Good coffee. Thoughtful gifting. Better moments.
            </p>
          </div>
        </footer>
      </main>

      {/* Mobile cart drawer */}
      {mobileCartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end overflow-hidden lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Your shopping cart"
        >
          <div
            className="fixed inset-0 bg-espresso-950/55 backdrop-blur-sm"
            onClick={() => setMobileCartOpen(false)}
          />

          <div className="relative z-10 flex h-[100dvh] w-full max-w-md flex-col overflow-hidden border-l border-oat-200 bg-oat-50 shadow-2xl">
            {/* Mobile drawer header */}
            <div className="flex shrink-0 items-center justify-between border-b border-oat-200 bg-white px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-espresso-900 text-crema-400">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-espresso-950">
                    Your order
                  </h2>
                  <p className="text-[10px] font-medium uppercase tracking-[0.13em] text-espresso-500">
                    Review your selection
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-oat-200 bg-white text-espresso-700 transition hover:bg-oat-100 active:scale-95"
                aria-label="Close cart"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Constrained mobile cart area */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4 sm:p-5">
              {cartPanel}
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <OrderReceipt
          receipt={receipt}
          onClose={() => setReceipt(null)}
        />
      )}
    </div>
  );
}

export default App;
