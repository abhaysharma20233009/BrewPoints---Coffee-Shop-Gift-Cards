import { useCallback, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Gift, RefreshCw, ShoppingBag, X } from "lucide-react";
import { CartContent } from "./components/CartContent";
import { Header } from "./components/Header";
import { OrderReceipt } from "./components/OrderReceipt";
import { ProductCard } from "./components/ProductCard";
import { useCart } from "./hooks/useCart";
import { useCatalogSync } from "./hooks/useCatalogSync";
import { useGiftCard } from "./hooks/useGiftCard";
import { brewpointsApi, StorefrontApiError } from "./services/api";
import type { CheckoutReceipt, RealtimeProductEvent, StoreProduct } from "./types";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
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

  // Keeps the active idempotency key stable across accidental double-clicks on the same checkout attempt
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
   * Fired immediately when Admin creates/updates a product or toggles `Accepts gift cards`
   * (SSE push < 200ms, or 2s polling fallback).
   */
  const handleRealtimeEvent = useCallback(
    async (event: RealtimeProductEvent) => {
      if (event.type === "product.eligibility.changed" && event.productId) {
        const freshCart = await cartState.refreshCart();
        if (!freshCart) return;

        const affectedItem = freshCart.items.find((i) => i.productId === event.productId);
        if (affectedItem) {
          if (event.acceptsGiftCards === false && giftCard.appliedCode) {
            giftCard.removeCard(
              `${affectedItem.title} no longer accepts gift cards. Your gift card was removed from the preview and no funds were deducted.`
            );
            showToast(`Updated: ${affectedItem.title} no longer accepts gift cards.`);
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

  const handleUpdateQuantity = async (lineItemId: string, quantity: number) => {
    setCheckoutError(null);
    invalidateIdempotencyKey();
    const updated = await cartState.updateQuantity(lineItemId, quantity);
    if (!updated) return;

    if (giftCard.appliedCode) {
      if (updated.items.length === 0) {
        giftCard.removeCard("Your cart is now empty, so the gift card preview was cleared.");
      } else if (!updated.giftCardEligible) {
        giftCard.removeCard(
          updated.ineligibilityMessage || "Your cart is no longer eligible for gift cards."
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
        giftCard.removeCard("Your cart is now empty, so the gift card preview was cleared.");
      } else if (!updated.giftCardEligible) {
        giftCard.removeCard(
          updated.ineligibilityMessage || "Your cart is no longer eligible for gift cards."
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
      setCheckoutError("Your cart is empty. Add at least one item before checking out.");
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError(null);

    const idemKey = idempotencyKeyRef.current ?? generateIdempotencyKey();
    idempotencyKeyRef.current = idemKey;

    try {
      const { receipt: completed } = await brewpointsApi.checkout(cartState.cart.id, {
        giftCardCode: giftCard.appliedCode,
        idempotencyKey: idemKey,
      });

      setReceipt(completed);
      setMobileCartOpen(false);
      giftCard.reset();
      invalidateIdempotencyKey();
      await Promise.all([cartState.startFreshCart(), catalog.refreshProducts()]);
    } catch (err) {
      invalidateIdempotencyKey();
      if (err instanceof StorefrontApiError) {
        setCheckoutError(err.message);
        if (err.code === "INELIGIBLE_ITEMS") {
          await cartState.refreshCart();
          giftCard.removeCard(err.message);
        }
        if (err.code === "INSUFFICIENT_STOCK" || err.code === "PRODUCT_UNAVAILABLE") {
          await Promise.all([catalog.refreshProducts(), cartState.refreshCart()]);
        }
      } else {
        setCheckoutError("Checkout failed unexpectedly. No charges were applied. Please retry.");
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
    <div className="min-h-screen bg-oat-50">
      <Header
        itemCount={cartState.cart?.itemCount ?? 0}
        syncStatus={catalog.syncStatus}
        onOpenCart={() => setMobileCartOpen(true)}
      />

      {toastMessage && (
        <div className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-full bg-espresso-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg ring-1 ring-crema-500/30">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Catalog Section */}
          <section className="lg:col-span-8">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-espresso-900 px-6 py-6 text-white shadow-sm">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-crema-500/20 px-3 py-1 text-xs font-semibold text-crema-400">
                  <Gift className="h-3.5 w-3.5" />
                  Digital Gift Cards Accepted
                </span>
                <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
                  Freshly Roasted, Made to Order
                </h2>
                <p className="mt-1.5 max-w-xl text-sm text-crema-100/80">
                  Apply one admin-issued digital gift card code at checkout. Unused value stays on your card for your next cup.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void catalog.refreshProducts()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold text-crema-100 transition hover:bg-white/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>

            {catalog.error && (
              <div
                role="alert"
                className="mb-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
              >
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">Unable to load menu</p>
                  <p className="mt-0.5 text-xs">{catalog.error}</p>
                </div>
              </div>
            )}

            {catalog.loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[1, 2, 3, 4].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="h-52 animate-pulse rounded-2xl border border-oat-200 bg-white/70 p-5"
                  />
                ))}
              </div>
            ) : catalog.products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-oat-300 bg-white p-12 text-center">
                <p className="text-base font-semibold text-espresso-900">No menu items published yet</p>
                <p className="mt-1 text-sm text-espresso-600">
                  Run the database seed script or publish products in Medusa Admin.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {catalog.products.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantityInCart={quantityByVariant.get(product.variantId) ?? 0}
                    disabled={cartState.mutating || checkoutLoading}
                    justUpdated={catalog.lastUpdatedProductId === product.id}
                    onAdd={handleAddProduct}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Desktop Sticky Cart Sidebar */}
          <aside className="hidden lg:col-span-4 lg:block">
            <div className="sticky top-24 flex max-h-[calc(100vh-7.5rem)] flex-col rounded-2xl border border-oat-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between border-b border-oat-100 pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-crema-500" />
                  <h2 className="text-lg font-bold text-espresso-950">Your Order</h2>
                </div>
                <span className="rounded-full bg-oat-100 px-2.5 py-0.5 text-xs font-semibold text-espresso-800 tabular-nums">
                  {cartState.cart?.itemCount ?? 0} items
                </span>
              </div>
              <div className="min-h-0 flex-1">{cartPanel}</div>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-espresso-950/50 backdrop-blur-xs"
            onClick={() => setMobileCartOpen(false)}
          />
          <div className="relative z-10 flex h-full w-full max-w-md flex-col bg-white p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-oat-100 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-crema-500" />
                <h2 className="text-lg font-bold text-espresso-950">Your Order</h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="rounded-lg p-1.5 text-espresso-700 hover:bg-oat-100"
                aria-label="Close cart"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{cartPanel}</div>
          </div>
        </div>
      )}

      {receipt && <OrderReceipt receipt={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

export default App;
