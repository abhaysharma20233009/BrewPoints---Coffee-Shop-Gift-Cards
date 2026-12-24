export interface StoreProduct {
  id: string;
  variantId: string;
  sku: string | null;
  title: string;
  handle: string;
  description: string | null;
  unitPrice: number;
  currencyCode: string;
  stockQuantity: number;
  inStock: boolean;
  acceptsGiftCards: boolean;
  thumbnail: string | null;
}

export interface StoreCartItem {
  lineItemId: string;
  productId: string;
  variantId: string;
  sku: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  acceptsGiftCards: boolean;
  stockQuantity: number;
}

export interface IneligibleItemInfo {
  lineItemId: string;
  productId: string;
  sku: string | null;
  title: string;
  reason: string;
  ruleName: string;
}

export interface StoreCart {
  id: string;
  currencyCode: string;
  regionId: string;
  items: StoreCartItem[];
  itemCount: number;
  subtotal: number;
  giftCardEligible: boolean;
  ineligibleItems: IneligibleItemInfo[];
  ineligibilityMessage: string | null;
}

export interface GiftCardPreviewResponse {
  valid: boolean;
  codeMasked: string;
  expiresAt: string | null;
  subtotal: number;
  availableBalance: number;
  amountCoveredByCard: number;
  amountStillDue: number;
  projectedCardBalance: number;
  currencyCode: string;
  eligible: boolean;
  ineligibleItems: IneligibleItemInfo[];
  message: string | null;
}

export interface CheckoutReceipt {
  orderId: string;
  orderDisplayId: number | string;
  subtotal: number;
  amountPaidByCard: number;
  amountPaidSeparately: number;
  updatedCardBalance: number | null;
  maskedGiftCardCode: string | null;
  currencyCode: string;
  completedAt: string;
  replayed?: boolean;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export interface RealtimeProductEvent {
  type: "product.eligibility.changed" | "product.catalog.changed" | "connected" | "heartbeat";
  productId?: string;
  sku?: string | null;
  title?: string;
  acceptsGiftCards?: boolean;
  action?: "created" | "updated" | "deleted";
  timestamp?: string;
}

export type SyncStatus = "live" | "connecting" | "polling";
