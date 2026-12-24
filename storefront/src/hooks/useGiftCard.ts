import { useCallback, useRef, useState } from "react";
import { brewpointsApi, StorefrontApiError } from "../services/api";
import type { GiftCardPreviewResponse } from "../types";

export interface UseGiftCardResult {
  codeInput: string;
  setCodeInput: (value: string) => void;
  appliedCode: string | null;
  preview: GiftCardPreviewResponse | null;
  loading: boolean;
  error: string | null;
  removalNotice: string | null;
  applyCode: (cartId: string, overrideCode?: string) => Promise<boolean>;
  revalidatePreview: (cartId: string) => Promise<void>;
  removeCard: (reason?: string) => void;
  clearNotices: () => void;
  reset: () => void;
}

/**
 * Manages the visual preview of a single gift card code.
 *
 * CRITICAL RULE:
 * - Zero balance calculations happen here. Every displayed rupee figure comes verbatim
 *   from `POST /store/brewpoints/carts/:id/gift-card-preview`.
 * - Applying or removing a code NEVER mutates card balance on the backend.
 * - If product eligibility changes (real-time SSE event) or the cart becomes ineligible,
 *   the card preview is automatically removed with a clear explanation.
 */
export function useGiftCard(): UseGiftCardResult {
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [preview, setPreview] = useState<GiftCardPreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removalNotice, setRemovalNotice] = useState<string | null>(null);

  const appliedCodeRef = useRef<string | null>(null);
  appliedCodeRef.current = appliedCode;

  const removeCard = useCallback((reason?: string) => {
    setAppliedCode(null);
    setPreview(null);
    setError(null);
    if (reason) {
      setRemovalNotice(reason);
    }
  }, []);

  const applyCode = useCallback(
    async (cartId: string, overrideCode?: string): Promise<boolean> => {
      const normalized = (overrideCode ?? codeInput).trim().toUpperCase();
      if (!normalized) {
        setError("Please enter a gift card code.");
        return false;
      }

      setLoading(true);
      setError(null);
      setRemovalNotice(null);

      try {
        const result = await brewpointsApi.previewGiftCard(cartId, normalized);
        setAppliedCode(normalized);
        setCodeInput(normalized);
        setPreview(result);
        return true;
      } catch (err) {
        setAppliedCode(null);
        setPreview(null);
        if (err instanceof StorefrontApiError) {
          setError(err.message);
        } else {
          setError("Could not validate gift card. Please try again.");
        }
        return false;
      } finally {
        setLoading(false);
      }
    },
    [codeInput]
  );

  const revalidatePreview = useCallback(
    async (cartId: string) => {
      const code = appliedCodeRef.current;
      if (!code) return;

      try {
        const result = await brewpointsApi.previewGiftCard(cartId, code);
        setPreview(result);
        setError(null);
      } catch (err) {
        const message =
          err instanceof StorefrontApiError
            ? err.message
            : "Your gift card was removed because the cart is no longer eligible.";
        removeCard(`Gift card removed: ${message}`);
      }
    },
    [removeCard]
  );

  const clearNotices = useCallback(() => {
    setError(null);
    setRemovalNotice(null);
  }, []);

  const reset = useCallback(() => {
    setCodeInput("");
    setAppliedCode(null);
    setPreview(null);
    setError(null);
    setRemovalNotice(null);
  }, []);

  return {
    codeInput,
    setCodeInput,
    appliedCode,
    preview,
    loading,
    error,
    removalNotice,
    applyCode,
    revalidatePreview,
    removeCard,
    clearNotices,
    reset,
  };
}
