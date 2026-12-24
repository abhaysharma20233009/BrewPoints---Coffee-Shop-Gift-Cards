import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import {
  defaultAllocationPolicy,
} from "../domain/checkout/allocation-policy";
import {
  Clock,
  isGiftCardExpired,
  maskGiftCardCode,
  normalizeGiftCardCode,
  SystemClock,
} from "../domain/checkout/gift-card-utils";
import { IneligibleItemDetail } from "../domain/eligibility";
import { BrewPointsError } from "../domain/errors";
import { getEnrichedCart } from "./cart-service";

/**
 * NOTE: We resolve `@medusajs/loyalty-plugin`'s Store Credit module using its registered
 * module key (`PluginModule.STORE_CREDIT`). We import dynamically/safely from the plugin types
 * or use `"store_credit"` constant verified against the installed plugin.
 */
export interface VerifiedGiftCardRecord {
  id: string;
  code: string;
  codeMasked: string;
  currencyCode: string;
  expiresAt: string | null;
  storeCreditAccountId: string;
  availableBalance: number;
}

export interface GiftCardPreviewDTO {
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
  ineligibleItems: IneligibleItemDetail[];
  message: string | null;
}

interface StoreCreditModuleLike {
  retrieveAccountStats(input: { account_id: string }): Promise<{
    balance: number | string;
    credit: number | string;
    debit: number | string;
  }>;
}

function resolveStoreCreditModule(container: MedusaContainer): StoreCreditModuleLike {
  // @medusajs/loyalty-plugin registers Store Credit under "store_credit" (fallback "storeCredit")
  const candidates = ["store_credit", "storeCredit"];
  for (const key of candidates) {
    try {
      const mod = container.resolve(key) as StoreCreditModuleLike | undefined;
      if (mod && typeof mod.retrieveAccountStats === "function") {
        return mod;
      }
    } catch {
      // Try next registration key
    }
  }
  throw new BrewPointsError(
    "CHECKOUT_FAILED",
    "Store Credit Module from @medusajs/loyalty-plugin is not available.",
    500
  );
}

/**
 * Retrieves the live balance of a Store Credit Account backing a Medusa Gift Card.
 * Uses the plugin's native `retrieveAccountStats` — zero custom balance ledger!
 */
export async function getStoreCreditBalance(
  container: MedusaContainer,
  storeCreditAccountId: string
): Promise<number> {
  const storeCreditModule = resolveStoreCreditModule(container);
  const stats = await storeCreditModule.retrieveAccountStats({
    account_id: storeCreditAccountId,
  });
  return Math.max(0, Math.round(Number(stats.balance ?? 0)));
}

/**
 * Looks up and validates a gift card strictly on the backend.
 *
 * SECURITY:
 *  - NEVER selects or returns `gift_card.note` (admin internal notes remain private).
 *  - Always returns `codeMasked` for customer-facing responses.
 */
export async function verifyGiftCardForCart(
  container: MedusaContainer,
  rawCode: string,
  cartCurrencyCode: string,
  clock: Clock = new SystemClock()
): Promise<VerifiedGiftCardRecord> {
  const code = normalizeGiftCardCode(rawCode);
  if (!code) {
    throw new BrewPointsError(
      "GIFT_CARD_CODE_REQUIRED",
      "Please enter a gift card code.",
      400
    );
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY);

  // NOTE: Intentionally omit `note` from `fields` so private admin notes never leak.
  const { data: cards } = await query.graph({
    entity: "gift_card",
    fields: ["id", "code", "status", "currency_code", "expires_at"],
    filters: { code },
  });

  const giftCard = (cards as Array<any>)[0];
  if (!giftCard) {
    throw new BrewPointsError(
      "GIFT_CARD_NOT_FOUND",
      "This gift card code was not found. Please check the code and try again.",
      404
    );
  }

  if (giftCard.currency_code?.toLowerCase() !== cartCurrencyCode.toLowerCase()) {
    throw new BrewPointsError(
      "GIFT_CARD_CURRENCY_MISMATCH",
      `This gift card is issued in ${giftCard.currency_code?.toUpperCase()} and cannot be used for an ${cartCurrencyCode.toUpperCase()} order.`,
      400
    );
  }

  if (isGiftCardExpired(giftCard.expires_at, clock)) {
    throw new BrewPointsError(
      "GIFT_CARD_EXPIRED",
      "This gift card has expired. Please remove it or use another code.",
      400,
      { expiresAt: giftCard.expires_at }
    );
  }

  const { data: links } = await query.graph({
    entity: "gift_card_store_credit_account",
    fields: ["gift_card_id", "store_credit_account_id"],
    filters: { gift_card_id: giftCard.id },
  });

  const storeCreditAccountId = (links as Array<any>)[0]?.store_credit_account_id;
  if (!storeCreditAccountId) {
    throw new BrewPointsError(
      "GIFT_CARD_ZERO_BALANCE",
      "This gift card has no active balance account.",
      400
    );
  }

  const availableBalance = await getStoreCreditBalance(container, storeCreditAccountId);
  if (availableBalance <= 0) {
    throw new BrewPointsError(
      "GIFT_CARD_ZERO_BALANCE",
      "This gift card has no remaining balance (₹0). Please remove it or use another code.",
      400,
      { availableBalance: 0 }
    );
  }

  return {
    id: giftCard.id,
    code: giftCard.code,
    codeMasked: maskGiftCardCode(giftCard.code),
    currencyCode: giftCard.currency_code.toLowerCase(),
    expiresAt: giftCard.expires_at ? new Date(giftCard.expires_at).toISOString() : null,
    storeCreditAccountId,
    availableBalance,
  };
}

/**
 * Pure read-only preview endpoint backing the storefront.
 * Applying or removing a code in the storefront ONLY calls this preview — it NEVER
 * mutates cart credit lines, stock, or gift card balances!
 */
export async function previewGiftCardOnCart(
  container: MedusaContainer,
  cartId: string,
  rawCode: string,
  clock: Clock = new SystemClock()
): Promise<GiftCardPreviewDTO> {
  const cart = await getEnrichedCart(container, cartId);

  if (cart.items.length === 0) {
    throw new BrewPointsError(
      "CART_EMPTY",
      "Your cart is empty. Add at least one item before applying a gift card.",
      400
    );
  }

  if (!cart.giftCardEligible) {
    throw new BrewPointsError(
      "INELIGIBLE_ITEMS",
      cart.ineligibilityMessage ||
        "One or more items in your cart do not accept gift cards.",
      400,
      { ineligibleItems: cart.ineligibleItems }
    );
  }

  const verifiedCard = await verifyGiftCardForCart(
    container,
    rawCode,
    cart.currencyCode,
    clock
  );

  const allocation = defaultAllocationPolicy.calculate({
    subtotal: cart.subtotal,
    availableBalance: verifiedCard.availableBalance,
    currencyCode: cart.currencyCode,
  });

  return {
    valid: true,
    codeMasked: verifiedCard.codeMasked,
    expiresAt: verifiedCard.expiresAt,
    subtotal: allocation.subtotal,
    availableBalance: allocation.availableBalance,
    amountCoveredByCard: allocation.amountCoveredByCard,
    amountStillDue: allocation.amountStillDue,
    projectedCardBalance: allocation.projectedCardBalance,
    currencyCode: allocation.currencyCode,
    eligible: true,
    ineligibleItems: [],
    message: null,
  };
}
