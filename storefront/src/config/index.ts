export const STOREFRONT_CONFIG = {
  API_BASE_URL: import.meta.env.VITE_BACKEND_URL || "",
  PUBLISHABLE_API_KEY: import.meta.env.VITE_PUBLISHABLE_KEY || "",
  CURRENCY_SYMBOL: "₹",
  CURRENCY_CODE: "inr",
  CART_STORAGE_KEY: "brewpoints_cart_id",
  POLL_FALLBACK_INTERVAL_MS: 2000,
  SSE_RECONNECT_DELAY_MS: 1000,
} as const;

/**
 * Formats a whole-rupee INR amount returned by the backend for display.
 * Pure formatting helper — NEVER performs balance or allocation math.
 */
export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${STOREFRONT_CONFIG.CURRENCY_SYMBOL}${safe.toLocaleString("en-IN")}`;
}
