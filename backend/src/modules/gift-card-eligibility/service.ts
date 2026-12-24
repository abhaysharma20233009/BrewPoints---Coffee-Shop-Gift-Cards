import { MedusaService } from "@medusajs/framework/utils";
import { ProductGiftCardEligibility } from "./models/product-gift-card-eligibility";
import { BREWPOINTS_CONFIG } from "../../lib/config/constants";

/**
 * Dedicated service encapsulating CRUD and batch lookup for product gift card eligibility.
 * Abstracts storage so future rules (e.g. category eligibility) can coexist cleanly.
 */
class GiftCardEligibilityModuleService extends MedusaService({
  ProductGiftCardEligibility,
}) {
  /**
   * Resolves the persisted `accepts_gift_cards` flag for a list of product IDs.
   * Any product without an explicit record defaults to `true` (Yes) per spec.
   */
  public async getEligibilityMap(
    productIds: string[]
  ): Promise<Map<string, boolean>> {
    const uniqueIds = [...new Set(productIds.filter(Boolean))];
    const map = new Map<string, boolean>();
    for (const id of uniqueIds) {
      map.set(id, BREWPOINTS_CONFIG.DEFAULT_ACCEPTS_GIFT_CARDS);
    }
    if (uniqueIds.length === 0) {
      return map;
    }

    const records = await this.listProductGiftCardEligibilities({
      product_id: uniqueIds,
    });

    for (const record of records) {
      map.set(record.product_id, record.accepts_gift_cards);
    }

    return map;
  }

  /**
   * Idempotently sets or updates `accepts_gift_cards` for a single product.
   */
  public async setProductEligibility(
    productId: string,
    acceptsGiftCards: boolean,
    updatedByAdminId?: string | null
  ) {
    const existing = await this.listProductGiftCardEligibilities({
      product_id: productId,
    });

    if (existing.length > 0) {
      const [updated] = await this.updateProductGiftCardEligibilities([
        {
          id: existing[0].id,
          accepts_gift_cards: acceptsGiftCards,
          updated_by_admin_id: updatedByAdminId ?? existing[0].updated_by_admin_id ?? null,
        },
      ]);
      return updated;
    }

    return this.createProductGiftCardEligibilities({
      product_id: productId,
      accepts_gift_cards: acceptsGiftCards,
      updated_by_admin_id: updatedByAdminId ?? null,
    });
  }
}

export default GiftCardEligibilityModuleService;
