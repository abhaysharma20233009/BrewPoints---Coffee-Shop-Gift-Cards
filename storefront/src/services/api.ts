import { STOREFRONT_CONFIG } from "../config";
import type {
  ApiErrorPayload,
  CheckoutReceipt,
  GiftCardPreviewResponse,
  StoreCart,
  StoreProduct,
} from "../types";

export class StorefrontApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "StorefrontApiError";
    this.status = status;
    this.code = payload.code;
    this.details = payload.details;
  }
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(extra ?? {}),
  };
  if (STOREFRONT_CONFIG.PUBLISHABLE_API_KEY) {
    headers["x-publishable-api-key"] = STOREFRONT_CONFIG.PUBLISHABLE_API_KEY;
  }
  return headers;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${STOREFRONT_CONFIG.API_BASE_URL}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: buildHeaders(init.headers as Record<string, string> | undefined),
    });
  } catch {
    throw new StorefrontApiError(0, {
      code: "NETWORK_ERROR",
      message: "Unable to reach the BrewPoints server. Please make sure the backend is running.",
    });
  }

  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }
  console.log("res,",response);
  if (!response.ok) {
    const errObj =
      (json as { error?: ApiErrorPayload; message?: string } | null)?.error ??
      {
        code: "REQUEST_FAILED",
        message:
          (json as { message?: string } | null)?.message ||
          `Request failed with status ${response.status}.`,
      };
    throw new StorefrontApiError(response.status, errObj);
  }

  return json as T;
}

/**
 * Typed API client for all BrewPoints storefront operations.
 * Centralizes HTTP error handling, headers, and DTO contracts.
 */
export const brewpointsApi = {
  async listProducts(): Promise<{ products: StoreProduct[]; currencyCode: string }> {
    return request("/store/brewpoints/products");
  },

  async createCart(): Promise<{ cart: StoreCart }> {
    return request("/store/brewpoints/carts", { method: "POST" });
  },

  async getCart(cartId: string): Promise<{ cart: StoreCart }> {
    return request(`/store/brewpoints/carts/${encodeURIComponent(cartId)}`);
  },

  async addItem(
    cartId: string,
    variantId: string,
    quantity = 1
  ): Promise<{ cart: StoreCart }> {
    return request(`/store/brewpoints/carts/${encodeURIComponent(cartId)}/items`, {
      method: "POST",
      body: JSON.stringify({ variant_id: variantId, quantity }),
    });
  },

  async getCartStatus(
  cartId: string
): Promise<{
  cart_id: string;
  is_completed: boolean;
  completed_at: string | null;
}> {
  return request(
    `/store/brewpoints/carts/${encodeURIComponent(cartId)}/status`
  );
},
  async updateItemQuantity(
    cartId: string,
    lineItemId: string,
    quantity: number
  ): Promise<{ cart: StoreCart }> {
    return request(
      `/store/brewpoints/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(lineItemId)}`,
      {
        method: "POST",
        body: JSON.stringify({ quantity }),
      }
    );
  },

  async removeItem(cartId: string, lineItemId: string): Promise<{ cart: StoreCart }> {
    return request(
      `/store/brewpoints/carts/${encodeURIComponent(cartId)}/items/${encodeURIComponent(lineItemId)}`,
      {
        method: "DELETE",
      }
    );
  },

  async previewGiftCard(
    cartId: string,
    code: string
  ): Promise<GiftCardPreviewResponse> {
    return request(
      `/store/brewpoints/carts/${encodeURIComponent(cartId)}/gift-card-preview`,
      {
        method: "POST",
        body: JSON.stringify({ code }),
      }
    );
  },

  async checkout(
    cartId: string,
    params: {
      giftCardCode?: string | null;
      idempotencyKey: string;
      customerEmail?: string;
    }
  ): Promise<{ receipt: CheckoutReceipt }> {
    return request(`/store/brewpoints/carts/${encodeURIComponent(cartId)}/checkout`, {
      method: "POST",
      body: JSON.stringify({
        gift_card_code: params.giftCardCode || undefined,
        idempotency_key: params.idempotencyKey,
        customer_email: params.customerEmail || "guest@brewpoints.local",
      }),
    });
  },
};
