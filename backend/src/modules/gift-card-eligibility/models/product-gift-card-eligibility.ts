import { model } from "@medusajs/framework/utils";

/**
 * Extends Medusa's Product Module without modifying core packages.
 * Linked 1:1 to `product.id` via `src/links/product-gift-card-eligibility.ts`.
 *
 * Defaults `accepts_gift_cards` to `true` (Yes) for every newly created product.
 */
export const ProductGiftCardEligibility = model.define(
  "product_gift_card_eligibility",
  {
    id: model.id({ prefix: "pgce" }).primaryKey(),
    product_id: model.text().unique(),
    accepts_gift_cards: model.boolean().default(true),
    updated_by_admin_id: model.text().nullable(),
  }
);
