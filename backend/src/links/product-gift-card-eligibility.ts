import { defineLink } from "@medusajs/framework/utils";
import ProductModule from "@medusajs/medusa/product";
import GiftCardEligibilityModule from "../modules/gift-card-eligibility";

/**
 * Read-only, non-invasive link connecting Medusa's core Product model to BrewPoints'
 * `ProductGiftCardEligibility` extension table.
 */
export default defineLink(
  ProductModule.linkable.product,
  GiftCardEligibilityModule.linkable.productGiftCardEligibility
);
