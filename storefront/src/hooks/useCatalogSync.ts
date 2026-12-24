
import { useCallback, useEffect, useRef, useState } from "react";
import { STOREFRONT_CONFIG } from "../config";
import { brewpointsApi } from "../services/api";
import type { RealtimeProductEvent, StoreProduct, SyncStatus } from "../types";

export interface UseCatalogSyncResult {
  products: StoreProduct[];
  loading: boolean;
  error: string | null;
  syncStatus: SyncStatus;
  lastUpdatedProductId: string | null;
  refreshProducts: () => Promise<StoreProduct[]>;
}

export function useCatalogSync(
  onProductEvent?: (event: RealtimeProductEvent) => void
): UseCatalogSyncResult {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("connecting");
  const [lastUpdatedProductId, setLastUpdatedProductId] = useState<string | null>(null);

  const onEventRef = useRef(onProductEvent);
  onEventRef.current = onProductEvent;
  const flashTimerRef = useRef<number | null>(null);

  const refreshProducts = useCallback(async () => {
    try {
      const data = await brewpointsApi.listProducts();
      setProducts(data.products);
      setError(null);
      return data.products;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load BrewPoints menu.";
      setError(message);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshProducts();
  }, [refreshProducts]);

  useEffect(() => {
    let closed = false;
    let pollInterval: number | null = null;
    let reconnectTimeout: number | null = null;
    let abortController: AbortController | null = null;
    let reconnectAttempts = 0;

    const startPollingFallback = () => {
      if (pollInterval !== null || closed) return;

      setSyncStatus("polling");
      pollInterval = window.setInterval(() => {
        void refreshProducts();
      }, STOREFRONT_CONFIG.POLL_FALLBACK_INTERVAL_MS);
    };

    const stopPollingFallback = () => {
      if (pollInterval !== null) {
        window.clearInterval(pollInterval);
        pollInterval = null;
      }
    };

    const scheduleReconnect = () => {
      if (closed || reconnectTimeout !== null) return;

      const delay = Math.min(
        STOREFRONT_CONFIG.SSE_RECONNECT_DELAY_MS *
          3 *
          Math.pow(2, reconnectAttempts),
        30000
      );

      reconnectAttempts++;

      reconnectTimeout = window.setTimeout(() => {
        reconnectTimeout = null;
        void connectSse();
      }, delay);
    };

    const handleEvent = (data: string) => {
      try {
        const event = JSON.parse(data) as RealtimeProductEvent;

        if (event.type === "heartbeat" || event.type === "connected") {
          setSyncStatus("live");
          return;
        }

        if (event.productId) {
          setLastUpdatedProductId(event.productId);

          if (flashTimerRef.current !== null) {
            window.clearTimeout(flashTimerRef.current);
          }

          flashTimerRef.current = window.setTimeout(() => {
            setLastUpdatedProductId(null);
          }, 2200);
        }

        void refreshProducts();
        onEventRef.current?.(event);
      } catch {
        // Ignore malformed SSE frames
      }
    };

    const connectSse = async (): Promise<void> => {
      if (closed) return;

      abortController = new AbortController();

      try {
        const response = await fetch(
          `${STOREFRONT_CONFIG.API_BASE_URL}/store/brewpoints/events`,
          {
            method: "GET",
            headers: {
              Accept: "text/event-stream",
              "x-publishable-api-key":
                STOREFRONT_CONFIG.PUBLISHABLE_API_KEY,
            },
            signal: abortController.signal,
          }
        );

        if (!response.ok || !response.body) {
          throw new Error(`SSE connection failed: ${response.status}`);
        }

        reconnectAttempts = 0;
        stopPollingFallback();
        setSyncStatus("live");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!closed) {
          const { done, value } = await reader.read();

          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            if (closed) break;

            const data = frame
              .split(/\r?\n/)
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trimStart())
              .join("\n");

            if (data) handleEvent(data);
          }
        }

        if (!closed) {
          throw new Error("SSE connection closed.");
        }
      } catch (err) {
        if (closed) return;

        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        abortController?.abort();
        startPollingFallback();
        scheduleReconnect();
      }
    };

    void connectSse();

    return () => {
      closed = true;

      stopPollingFallback();

      if (reconnectTimeout !== null) {
        window.clearTimeout(reconnectTimeout);
      }

      abortController?.abort();

      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [refreshProducts]);

  return {
    products,
    loading,
    error,
    syncStatus,
    lastUpdatedProductId,
    refreshProducts,
  };
}
