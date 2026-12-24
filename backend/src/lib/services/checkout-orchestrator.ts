import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import { addGiftCardToCartWorkflow } from "@medusajs/loyalty-plugin/workflows";
import {
  addShippingMethodToCartWorkflow,
  completeCartWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow,
  updateCartWorkflow,
} from "@medusajs/medusa/core-flows";
import { BREWPOINTS_CONFIG } from "../config/constants";
import {
  CheckoutReceipt,
  sharedIdempotencyGuard,
} from "../domain/checkout/checkout-guard";
import {
  Clock,
  normalizeGiftCardCode,
  SystemClock,
} from "../domain/checkout/gift-card-utils";
import { defaultAllocationPolicy } from "../domain/checkout/allocation-policy";
import { BrewPointsError, isBrewPointsError } from "../domain/errors";
import { realtimeEventBus } from "../domain/events/realtime-event-bus";
import { getEnrichedCart } from "./cart-service";
import { getStoreCreditBalance, verifyGiftCardForCart } from "./gift-card-service";

export interface CheckoutInput {
  cartId: string;
  giftCardCode?: string | null;
  idempotencyKey: string;
  customerEmail?: string;
  clock?: Clock;
}

async function findExistingOrderByIdempotencyKey(
  container: MedusaContainer,
  idempotencyKey: string
): Promise<CheckoutReceipt | null> {
  const orderModule = container.resolve(Modules.ORDER);
  const recentOrders = await orderModule.listOrders({}, { take: 100, order: { created_at: "DESC" } });

  const matched = recentOrders.find(
    (order) =>
      order.metadata?.[BREWPOINTS_CONFIG.ORDER_METADATA_IDEMPOTENCY_KEY] ===
      idempotencyKey
  );

  if (!matched) return null;

  const meta = (matched.metadata ?? {}) as Record<string, unknown>;
  return {
    orderId: matched.id,
    orderDisplayId: matched.display_id ?? matched.id,
    subtotal: Number(meta.brewpoints_subtotal ?? matched.subtotal ?? 0),
    amountPaidByCard: Number(meta[BREWPOINTS_CONFIG.ORDER_METADATA_PAID_BY_CARD_KEY] ?? 0),
    amountPaidSeparately: Number(
      meta[BREWPOINTS_CONFIG.ORDER_METADATA_PAID_SEPARATELY_KEY] ?? 0
    ),
    updatedCardBalance:
      typeof meta[BREWPOINTS_CONFIG.ORDER_METADATA_BALANCE_AFTER_KEY] === "number"
        ? (meta[BREWPOINTS_CONFIG.ORDER_METADATA_BALANCE_AFTER_KEY] as number)
        : null,
    maskedGiftCardCode:
      typeof meta[BREWPOINTS_CONFIG.ORDER_METADATA_GIFT_CARD_MASKED_KEY] === "string"
        ? (meta[BREWPOINTS_CONFIG.ORDER_METADATA_GIFT_CARD_MASKED_KEY] as string)
        : null,
    currencyCode: (matched.currency_code || BREWPOINTS_CONFIG.CURRENCY_CODE).toLowerCase(),
    completedAt: new Date(matched.created_at ?? Date.now()).toISOString(),
    replayed: true,
  };
}

/**
 * Facade / Orchestrator pattern for BrewPoints checkout.
 *
 * Responsibilities:
 *  1. Prevents duplicate deductions & race conditions via `IdempotencyGuard` + keyed locks
 *     (and persistent `order.metadata` check).
 *  2. Re-verifies empty cart, live stock, all-or-nothing eligibility, gift card expiry,
 *     and available balance right at commit time.
 *  3. Delegates gift card application to `@medusajs/loyalty-plugin`'s `addGiftCardToCartWorkflow`.
 *  4. Creates a simulated system payment session (`pp_system_default`) for any remainder due.
 *  5. Delegates order placement, inventory decrement, and gift card debit to Medusa's native
 *     `completeCartWorkflow` (which invokes our validation hook + plugin's credit-line debit hook).
 *  6. Returns a receipt containing ONLY the masked gift card code.
 */
export async function executeBrewPointsCheckout(
  container: MedusaContainer,
  input: CheckoutInput
): Promise<CheckoutReceipt> {
  const idempotencyKey = (input.idempotencyKey ?? "").trim();
  if (!idempotencyKey) {
    throw new BrewPointsError(
      "INVALID_INPUT",
      "An idempotency key is required to safely complete checkout.",
      400
    );
  }

  const normalizedCode = input.giftCardCode
    ? normalizeGiftCardCode(input.giftCardCode)
    : null;

  const lockKeys = [`cart:${input.cartId}`];
  if (normalizedCode) {
    lockKeys.push(`card:${normalizedCode}`);
  }

  return sharedIdempotencyGuard.executeOnce(idempotencyKey, lockKeys, async () => {
    // Persistent deduplication check (survives process restarts)
    const persistedReceipt = await findExistingOrderByIdempotencyKey(
      container,
      idempotencyKey
    );
    if (persistedReceipt) {
      return persistedReceipt;
    }

    const clock = input.clock ?? new SystemClock();
    const query = container.resolve(ContainerRegistrationKeys.QUERY);
    const orderModule = container.resolve(Modules.ORDER);

    // 1. Load fresh cart & re-verify items and live stock
    const cart = await getEnrichedCart(container, input.cartId);

    if (cart.items.length === 0) {
      throw new BrewPointsError(
        "CART_EMPTY",
        "Your cart is empty. Add at least one item before checking out.",
        400
      );
    }

    for (const item of cart.items) {
      if (item.stockQuantity < item.quantity) {
        throw new BrewPointsError(
          "INSUFFICIENT_STOCK",
          item.stockQuantity <= 0
            ? `${item.title} is currently out of stock.`
            : `Only ${item.stockQuantity} of ${item.title} available in stock.`,
          400,
          { productId: item.productId, available: item.stockQuantity, requested: item.quantity }
        );
      }
    }

    // 2. If a gift card code is provided, re-verify eligibility, expiry, currency & balance
    let verifiedCard: Awaited<ReturnType<typeof verifyGiftCardForCart>> | null = null;
    let amountPaidByCard = 0;
    let amountPaidSeparately = cart.subtotal;

    if (normalizedCode) {
      if (!cart.giftCardEligible) {
        throw new BrewPointsError(
          "INELIGIBLE_ITEMS",
          cart.ineligibilityMessage ||
            "One or more items in your cart do not accept gift cards. Remove them or remove the gift card to continue.",
          400,
          { ineligibleItems: cart.ineligibleItems }
        );
      }

      verifiedCard = await verifyGiftCardForCart(
        container,
        normalizedCode,
        cart.currencyCode,
        clock
      );

      const allocation = defaultAllocationPolicy.calculate({
        subtotal: cart.subtotal,
        availableBalance: verifiedCard.availableBalance,
        currencyCode: cart.currencyCode,
      });

      amountPaidByCard = allocation.amountCoveredByCard;
      amountPaidSeparately = allocation.amountStillDue;
    }

    // 3. Ensure cart has customer email & shipping address for Medusa order creation
    await updateCartWorkflow(container).run({
      input: {
        id: cart.id,
        email: input.customerEmail || "guest@brewpoints.local",
        shipping_address: {
          first_name: "BrewPoints",
          last_name: "Customer",
          address_1: "Counter Pickup",
          city: "Bengaluru",
          country_code: BREWPOINTS_CONFIG.DEFAULT_COUNTRY_CODE,
          postal_code: "560038",
        },
        billing_address: {
          first_name: "BrewPoints",
          last_name: "Customer",
          address_1: "Counter Pickup",
          city: "Bengaluru",
          country_code: BREWPOINTS_CONFIG.DEFAULT_COUNTRY_CODE,
          postal_code: "560038",
        },
      },
    });

    // 3b. Attach free Cafe Pickup shipping method if none is attached yet
    const { data: cartShippingData } = await query.graph({
      entity: "cart",
      fields: ["id", "shipping_methods.id"],
      filters: { id: cart.id },
    });
    const hasShippingMethod =
      ((cartShippingData as Array<any>)[0]?.shipping_methods?.length ?? 0) > 0;
    if (!hasShippingMethod) {
      const fulfillmentModule = container.resolve(Modules.FULFILLMENT);
      const shippingOptions = await fulfillmentModule.listShippingOptions({
        name: "Cafe Pickup (Free)",
      });
      if (shippingOptions[0]) {
        await addShippingMethodToCartWorkflow(container).run({
          input: {
            cart_id: cart.id,
            options: [{ id: shippingOptions[0].id }],
          },
        });
      }
    }

    // 4. Attach gift card via @medusajs/loyalty-plugin's official workflow
    if (verifiedCard) {
      const { data: existingCartData } = await query.graph({
        entity: "cart",
        fields: ["id", "gift_cards.code"],
        filters: { id: cart.id },
      });
      const alreadyAttached = ((existingCartData as Array<any>)[0]?.gift_cards ?? []).some(
        (gc: { code: string }) => gc.code === verifiedCard!.code
      );

      if (!alreadyAttached) {
        try {
          await addGiftCardToCartWorkflow(container).run({
            input: {
              cart_id: cart.id,
              code: verifiedCard.code,
            },
          });
        } catch (err) {
          throw new BrewPointsError(
            "CHECKOUT_FAILED",
            err instanceof Error
              ? err.message
              : "Could not apply gift card at checkout.",
            400
          );
        }
      }
    }

    // 5. Ensure simulated payment collection & session (`pp_system_default`) exist
    const { data: cartWithPay } = await query.graph({
      entity: "cart",
      fields: ["id", "payment_collection.id"],
      filters: { id: cart.id },
    });

    let paymentCollectionId: string | undefined =
      (cartWithPay as Array<any>)[0]?.payment_collection?.id;

    if (!paymentCollectionId) {
      const { result: payCol } = await createPaymentCollectionForCartWorkflow(
        container
      ).run({
        input: {
          cart_id: cart.id,
        },
      });
      paymentCollectionId = payCol.id;
    }

    if (paymentCollectionId) {
      await createPaymentSessionsWorkflow(container).run({
        input: {
          payment_collection_id: paymentCollectionId,
          provider_id: "pp_system_default",
        },
      });
    }

    // 6. Complete the cart via Medusa's native workflow
    //    (Triggers our `completeCartWorkflow.hooks.validate` AND the loyalty plugin's
    //     `confirmCartCreditLinesWorkflow` debit hook with automatic rollback!)
    let completedResult: any;
    try {
      const { result } = await completeCartWorkflow(container).run({
        input: { id: cart.id },
      });
      completedResult = result;
    } catch (err) {
      if (isBrewPointsError(err)) throw err;
      throw new BrewPointsError(
        "CHECKOUT_FAILED",
        err instanceof Error
          ? err.message
          : "Order confirmation failed. No funds or stock were deducted.",
        400
      );
    }

    if (!completedResult || completedResult.type !== "order") {
      throw new BrewPointsError(
        "CHECKOUT_FAILED",
        completedResult?.error?.message ||
          "Order could not be completed. No funds or stock were deducted.",
        400
      );
    }

    const order = completedResult.order;

    // 7. Read updated balance from Store Credit Module AFTER native debit
    let updatedCardBalance: number | null = null;
    if (verifiedCard) {
      updatedCardBalance = await getStoreCreditBalance(
        container,
        verifiedCard.storeCreditAccountId
      );
    }

    // 8. Persist idempotency key & masked receipt metadata on the Medusa order
    await orderModule.updateOrders(order.id, {
      metadata: {
        ...(order.metadata ?? {}),
        brewpoints_subtotal: cart.subtotal,
        [BREWPOINTS_CONFIG.ORDER_METADATA_IDEMPOTENCY_KEY]: idempotencyKey,
        [BREWPOINTS_CONFIG.ORDER_METADATA_PAID_BY_CARD_KEY]: amountPaidByCard,
        [BREWPOINTS_CONFIG.ORDER_METADATA_PAID_SEPARATELY_KEY]: amountPaidSeparately,
        [BREWPOINTS_CONFIG.ORDER_METADATA_BALANCE_AFTER_KEY]: updatedCardBalance,
        [BREWPOINTS_CONFIG.ORDER_METADATA_GIFT_CARD_MASKED_KEY]:
          verifiedCard?.codeMasked ?? null,
      },
    });

    // Notify open storefronts to refresh live stock quantities
    for (const item of cart.items) {
      realtimeEventBus.publish({
        type: BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_CATALOG_CHANGED,
        action: "updated",
        productId: item.productId,
        timestamp: new Date().toISOString(),
      });
    }

    return {
      orderId: order.id,
      orderDisplayId: order.display_id ?? order.id,
      subtotal: cart.subtotal,
      amountPaidByCard,
      amountPaidSeparately,
      updatedCardBalance,
      maskedGiftCardCode: verifiedCard?.codeMasked ?? null,
      currencyCode: cart.currencyCode,
      completedAt: new Date().toISOString(),
    };
  });
}
