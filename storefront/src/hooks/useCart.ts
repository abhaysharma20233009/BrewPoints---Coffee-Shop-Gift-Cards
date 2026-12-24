
import { useCallback, useEffect, useState } from "react";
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

export function useCart(): UseCartResult {
  const [cart, setCart] = useState<StoreCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Persist the active cart ID.
  const persistCartId = useCallback((id: string) => {
    try {
      window.localStorage.setItem(STOREFRONT_CONFIG.CART_STORAGE_KEY, id);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  // Remove the previous cart ID.
  const clearPersistedCartId = useCallback(() => {
    try {
      window.localStorage.removeItem(STOREFRONT_CONFIG.CART_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  // Detect a completed cart error returned by Medusa.
  const isCompletedCartError = (err: unknown): boolean => {
    return (
      err instanceof Error &&
      err.message.toLowerCase().includes("cart") &&
      err.message.toLowerCase().includes("already completed")
    );
  };

  // Create and activate a new cart.
  const createNewCart = useCallback(async (): Promise<StoreCart> => {
    const { cart: newCart } = await brewpointsApi.createCart();

    persistCartId(newCart.id);
    setCart(newCart);

    return newCart;
  }, [persistCartId]);

  // Ensure that an active cart exists.
  const ensureCartId = useCallback(async (): Promise<string> => {
    if (cart?.id) {
      return cart.id;
    }

    const newCart = await createNewCart();
    return newCart.id;
  }, [cart?.id, createNewCart]);

  // Initialize cart from localStorage.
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

          setCart(existing);
          return;
        } catch (err) {
          if (
            !(err instanceof StorefrontApiError && err.status === 404) &&
            !isCompletedCartError(err)
          ) {
            throw err;
          }

          clearPersistedCartId();
        }
      }

      await createNewCart();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to initialize cart."
      );
    } finally {
      setLoading(false);
    }
  }, [createNewCart, clearPersistedCartId]);

  useEffect(() => {
    void loadInitialCart();
  }, [loadInitialCart]);

  // Fetch the latest cart from the backend.
  const refreshCart = useCallback(async (): Promise<StoreCart | null> => {
    if (!cart?.id) {
      return null;
    }

    try {
      const { cart: fresh } = await brewpointsApi.getCart(cart.id);

      setCart(fresh);
      return fresh;
    } catch (err) {
      if (
        (err instanceof StorefrontApiError && err.status === 404) ||
        isCompletedCartError(err)
      ) {
        clearPersistedCartId();

        try {
          return await createNewCart();
        } catch (createError) {
          setError(
            createError instanceof Error
              ? createError.message
              : "Could not create a new cart."
          );
          return null;
        }
      }

      setError(
        err instanceof Error ? err.message : "Could not refresh cart."
      );

      return null;
    }
  }, [cart?.id, createNewCart, clearPersistedCartId]);

  // Add an item. If the old cart was completed, create a new cart
  // and retry the operation exactly once.
  const addItem = useCallback(
    async (
      variantId: string,
      quantity = 1
    ): Promise<StoreCart | null> => {
      setMutating(true);
      setError(null);

      try {
        let cartId = await ensureCartId();

        try {
          const { cart: updated } = await brewpointsApi.addItem(
            cartId,
            variantId,
            quantity
          );

          setCart(updated);
          return updated;
        } catch (err) {
          if (!isCompletedCartError(err)) {
            throw err;
          }

          clearPersistedCartId();
          setCart(null);

          // Create a fresh cart and retry once.
          const newCart = await createNewCart();
          cartId = newCart.id;

          const { cart: updated } = await brewpointsApi.addItem(
            cartId,
            variantId,
            quantity
          );

          setCart(updated);
          return updated;
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not add item to cart."
        );
        return null;
      } finally {
        setMutating(false);
      }
    },
    [ensureCartId, createNewCart, clearPersistedCartId]
  );

  // Update quantity.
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
        return updated;
      } catch (err) {
        if (isCompletedCartError(err)) {
          clearPersistedCartId();
          setCart(null);

          try {
            return await createNewCart();
          } catch (createError) {
            setError(
              createError instanceof Error
                ? createError.message
                : "Could not create a new cart."
            );
            return null;
          }
        }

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
    [cart?.id, createNewCart, clearPersistedCartId]
  );

  // Remove an item.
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
        return updated;
      } catch (err) {
        if (isCompletedCartError(err)) {
          clearPersistedCartId();
          setCart(null);

          try {
            return await createNewCart();
          } catch (createError) {
            setError(
              createError instanceof Error
                ? createError.message
                : "Could not create a new cart."
            );
            return null;
          }
        }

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
    [cart?.id, createNewCart, clearPersistedCartId]
  );

  // Explicitly start a fresh cart after successful checkout.
  const startFreshCart = useCallback(async (): Promise<StoreCart | null> => {
    setMutating(true);
    setError(null);

    try {
      clearPersistedCartId();
      setCart(null);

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
  }, [createNewCart, clearPersistedCartId]);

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
