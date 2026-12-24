import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils";
import { completeCartWorkflow } from "@medusajs/medusa/core-flows";
import { getEnrichedCart } from "../../lib/services/cart-service";
import { isGiftCardExpired } from "../../lib/domain/checkout/gift-card-utils";

/**
 * Hooks into Medusa's native `completeCartWorkflow.hooks.validate`.
 *
 * Re-verifies stock availability, product gift-card eligibility, and gift card expiry
 * right before payment authorization and @medusajs/loyalty-plugin's credit-line debit.
 * Any failure throws a MedusaError, aborting the workflow so neither stock nor gift card
 * balance is consumed.
 */
completeCartWorkflow.hooks.validate(async ({ cart }, { container }) => {
  const enrichedCart = await getEnrichedCart(container, cart.id);

  if (enrichedCart.items.length === 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Your cart is empty. Add items before completing checkout."
    );
  }

  // Re-verify live stock for every cart line item
  for (const item of enrichedCart.items) {
    if (item.stockQuantity < item.quantity) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        item.stockQuantity <= 0
          ? `${item.title} is currently out of stock.`
          : `Only ${item.stockQuantity} of ${item.title} left in stock.`
      );
    }
  }

  // Check if any gift cards are attached to this cart via the Loyalty Plugin link
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data: cartsWithCards } = await query.graph({
    entity: "cart",
    fields: ["id", "gift_cards.id", "gift_cards.code", "gift_cards.expires_at"],
    filters: { id: cart.id },
  });

  const attachedGiftCards: Array<{
    id: string;
    code: string;
    expires_at?: string | null;
  }> = (cartsWithCards as Array<any>)[0]?.gift_cards ?? [];

  if (attachedGiftCards.length === 0) {
    return;
  }

  // Enforce all-or-nothing eligibility across the entire cart
  if (!enrichedCart.giftCardEligible) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      enrichedCart.ineligibilityMessage ||
        "One or more items in your cart no longer accept gift cards. Remove the item or remove the gift card to continue."
    );
  }

  // Enforce expiry at the exact moment of checkout confirmation
  for (const giftCard of attachedGiftCards) {
    if (isGiftCardExpired(giftCard.expires_at)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "This gift card has expired. Please remove it or use another code."
      );
    }
  }
});
