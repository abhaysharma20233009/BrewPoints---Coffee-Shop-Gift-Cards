
import { useCallback, useEffect, useRef, useState } from "react";
import { STOREFRONT_CONFIG } from "../config";
import { brewpointsApi, StorefrontApiError } from "../services/api";
import type { StoreCart } from "../types";

export interface UseCartResult {
  cart: StoreCart | null;
  loading: boolean;
  mutating: boolean;
  error: string | null;
  clearError: () => void;
  refreshCart: () => Promise<StoreCart | null>;
  addItem: (variantId: string, quantity?: number) => Promise<StoreCart | null>;
  updateQuantity: (lineItemId: string, quantity: number) => Promise<StoreCart | null>;
  removeItem: (lineItemId: string) => Promise<StoreCart | null>;
  startFreshCart: () => Promise<StoreCart | null>;
}

const CHANNEL_NAME = "brewpoints-cart";
const CART_CHANGED_EVENT = "CART_CHANGED";

/**
 * Manages the active Medusa cart persisted in localStorage.
 * Synchronizes cart changes across tabs using BroadcastChannel.
 */
export function useCart(): UseCartResult {
  const [cart, setCart] = useState<StoreCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const syncRequestRef = useRef(0);

  const persistCartId = (id: string) => {
    try {
      window.localStorage.setItem(STOREFRONT_CONFIG.CART_STORAGE_KEY, id);
    } catch {
      // Ignore storage errors (private browsing)
    }
  };

  // Notify other tabs after a successful cart operation.
  const broadcastCartChange = useCallback(() => {
    channelRef.current?.postMessage({
      type: CART_CHANGED_EVENT,
    });
  }, []);

  const createNewCart = useCallback(async (): Promise<StoreCart | null> => {
    const { cart: newCart } = await brewpointsApi.createCart();

    persistCartId(newCart.id);
    setCart(newCart);
    broadcastCartChange();

    return newCart;
  }, [broadcastCartChange]);

  const ensureCartId = useCallback(async (): Promise<string> => {
    if (cart?.id) return cart.id;

    const newCart = await createNewCart();

    if (!newCart) {
      throw new Error("Could not initialize shopping cart.");
    }

    return newCart.id;
  }, [cart?.id, createNewCart]);

  const loadInitialCart = useCallback(async () => {
    try {
      const savedId = (() => {
        try {
          return window.localStorage.getItem(
            STOREFRONT_CONFIG.CART_STORAGE_KEY
          );
        } catch {
          return null;
        }
      })();

      if (savedId) {
        try {
          const { cart: existing } = await brewpointsApi.getCart(savedId);

          // Do not overwrite a newer cart ID selected by another tab.
          const currentId = window.localStorage.getItem(
            STOREFRONT_CONFIG.CART_STORAGE_KEY
          );

          if (currentId === savedId) {
            setCart(existing);
            return;
          }

          if (currentId) {
            const { cart: latest } = await brewpointsApi.getCart(currentId);
            setCart(latest);
            return;
          }
        } catch (err) {
          if (!(err instanceof StorefrontApiError && err.status === 404)) {
            throw err;
          }
        }
      }

      await createNewCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initialize cart."
      );
    } finally {
      setLoading(false);
    }
  }, [createNewCart]);

  // Set up cross-tab communication.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") {
      console.warn("BroadcastChannel is not supported in this browser.");
      return;
    }

    const channel = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = channel;

    channel.onmessage = async (event) => {
      if (event.data?.type !== CART_CHANGED_EVENT) return;

      try {
        // Always read the latest shared cart ID.
        const latestCartId = window.localStorage.getItem(
          STOREFRONT_CONFIG.CART_STORAGE_KEY
        );

        if (!latestCartId) return;

        // Prevent older asynchronous requests from overwriting newer state.
        const requestId = ++syncRequestRef.current;

        const { cart: latestCart } =
          await brewpointsApi.getCart(latestCartId);

        if (
          requestId === syncRequestRef.current &&
          window.localStorage.getItem(
            STOREFRONT_CONFIG.CART_STORAGE_KEY
          ) === latestCartId
        ) {
          setCart(latestCart);
        }
      } catch (err) {
        console.error("Failed to synchronize cart across tabs:", err);
      }
    };

    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  useEffect(() => {
    void loadInitialCart();
  }, [loadInitialCart]);

  const refreshCart = useCallback(async (): Promise<StoreCart | null> => {
    if (!cart?.id) return null;

    try {
      const { cart: fresh } = await brewpointsApi.getCart(cart.id);
      setCart(fresh);
      return fresh;
    } catch (err) {
      if (err instanceof StorefrontApiError && err.status === 404) {
        return createNewCart();
      }

      return null;
    }
  }, [cart?.id, createNewCart]);

  const addItem = useCallback(
    async (variantId: string, quantity = 1): Promise<StoreCart | null> => {
      setMutating(true);
      setError(null);

      try {
        const cartId = await ensureCartId();

        const { cart: updated } = await brewpointsApi.addItem(
          cartId,
          variantId,
          quantity
        );

        setCart(updated);
        broadcastCartChange();

        return updated;
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not add item to cart."
        );
        return null;
      } finally {
        setMutating(false);
      }
    },
    [ensureCartId, broadcastCartChange]
  );

  const updateQuantity = useCallback(
    async (
      lineItemId: string,
      quantity: number
    ): Promise<StoreCart | null> => {
      if (!cart?.id) return null;

      setMutating(true);
      setError(null);

      try {
        const { cart: updated } =
          quantity <= 0
            ? await brewpointsApi.removeItem(cart.id, lineItemId)
            : await brewpointsApi.updateItemQuantity(
                cart.id,
                lineItemId,
                quantity
              );

        setCart(updated);
        broadcastCartChange();

        return updated;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not update item quantity."
        );
        return null;
      } finally {
        setMutating(false);
      }
    },
    [cart?.id, broadcastCartChange]
  );

  const removeItem = useCallback(
    async (lineItemId: string): Promise<StoreCart | null> => {
      if (!cart?.id) return null;

      setMutating(true);
      setError(null);

      try {
        const { cart: updated } = await brewpointsApi.removeItem(
          cart.id,
          lineItemId
        );

        setCart(updated);
        broadcastCartChange();

        return updated;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not remove item from cart."
        );
        return null;
      } finally {
        setMutating(false);
      }
    },
    [cart?.id, broadcastCartChange]
  );

  const startFreshCart = useCallback(async (): Promise<StoreCart | null> => {
    setMutating(true);
    setError(null);

    try {
      return await createNewCart();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create a fresh cart."
      );
      return null;
    } finally {
      setMutating(false);
    }
  }, [createNewCart]);

  return {
    cart,
    loading,
    mutating,
    error,
    clearError: () => setError(null),
    refreshCart,
    addItem,
    updateQuantity,
    removeItem,
    startFreshCart,
  };
}
