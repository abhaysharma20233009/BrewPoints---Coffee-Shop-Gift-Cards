import { MedusaError } from "@medusajs/framework/utils";
import { addGiftCardToCartWorkflow } from "@medusajs/loyalty-plugin/workflows";
import { getEnrichedCart } from "../../lib/services/cart-service";

/**
 * Hooks into @medusajs/loyalty-plugin's native `addGiftCardToCartWorkflow.hooks.validate`.
 *
 * Ensures that even if a request bypasses the BrewPoints storefront and calls
 * `POST /store/carts/:id/gift-cards` directly, our backend still rejects carts containing
 * any product whose `accepts_gift_cards` flag is `false`.
 */
addGiftCardToCartWorkflow.hooks.validate(
  async ({ input }, { container }) => {
    const cart = await getEnrichedCart(container, input.cart_id);

    if (cart.items.length === 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Your cart is empty. Add at least one item before applying a gift card."
      );
    }

    if (!cart.giftCardEligible) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        cart.ineligibilityMessage ||
          "One or more items in your cart do not accept gift cards."
      );
    }
  }
);
