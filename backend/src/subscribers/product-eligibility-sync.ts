import { SubscriberArgs, SubscriberConfig } from "@medusajs/framework";
import { Modules } from "@medusajs/framework/utils";
import { GIFT_CARD_ELIGIBILITY_MODULE } from "../modules/gift-card-eligibility";
import type GiftCardEligibilityModuleService from "../modules/gift-card-eligibility/service";
import { BREWPOINTS_CONFIG } from "../lib/config/constants";
import { realtimeEventBus } from "../lib/domain/events/realtime-event-bus";

/**
 * Keeps the `product_gift_card_eligibility` extension synchronized with Medusa Product lifecycle
 * events and pushes real-time SSE notifications to open storefronts within milliseconds.
 *
 * - On `product.created`: Ensures a default `accepts_gift_cards = true` record & link exists.
 * - On `product.updated`: Reads current eligibility (and syncs if metadata was updated via standard form).
 * - On `product.deleted`: Notifies storefronts so deleted items refresh immediately.
 */
export default async function productEligibilitySyncHandler({
  event: { name, data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const productId = data?.id;
  if (!productId) return;

  const eligibilityService: GiftCardEligibilityModuleService = container.resolve(
    GIFT_CARD_ELIGIBILITY_MODULE
  );
  const productModule = container.resolve(Modules.PRODUCT);
  const link = container.resolve("link");
  const timestamp = new Date().toISOString();

  if (name === "product.deleted") {
    realtimeEventBus.publish({
      type: BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_CATALOG_CHANGED,
      action: "deleted",
      productId,
      timestamp,
    });
    return;
  }

  let product: {
    id: string;
    title: string;
    metadata?: Record<string, unknown> | null;
    variants?: Array<{ sku?: string | null }>;
  } | null = null;

  try {
    product = await productModule.retrieveProduct(productId, {
      relations: ["variants"],
    });
  } catch {
    return;
  }

  if (!product) return;

  const existingRecords = await eligibilityService.listProductGiftCardEligibilities({
    product_id: productId,
  });

  const metaValue = product.metadata?.[BREWPOINTS_CONFIG.PRODUCT_METADATA_ELIGIBILITY_KEY];
  const hasBooleanMeta = typeof metaValue === "boolean";

  if (name === "product.created" && existingRecords.length === 0) {
    const defaultValue = hasBooleanMeta
      ? metaValue
      : BREWPOINTS_CONFIG.DEFAULT_ACCEPTS_GIFT_CARDS;

    const created = await eligibilityService.setProductEligibility(
      productId,
      defaultValue,
      null
    );

    try {
      await link.create({
        [Modules.PRODUCT]: { product_id: productId },
        [GIFT_CARD_ELIGIBILITY_MODULE]: {
          product_gift_card_eligibility_id: created.id,
        },
      });
    } catch {
      // Link may already exist on idempotent retries
    }

    realtimeEventBus.publish({
      type: BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_CATALOG_CHANGED,
      action: "created",
      productId,
      timestamp,
    });
    return;
  }

  // On update, emit eligibility change if metadata changed or catalog changed otherwise
  let acceptsGiftCards =
    existingRecords[0]?.accepts_gift_cards ?? BREWPOINTS_CONFIG.DEFAULT_ACCEPTS_GIFT_CARDS;

  if (hasBooleanMeta && existingRecords[0]?.accepts_gift_cards !== metaValue) {
    await eligibilityService.setProductEligibility(productId, metaValue, null);
    acceptsGiftCards = metaValue;
  }

  realtimeEventBus.publish({
    type: BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_ELIGIBILITY_CHANGED,
    productId,
    sku: product.variants?.[0]?.sku ?? null,
    title: product.title,
    acceptsGiftCards,
    timestamp,
  });
}

export const config: SubscriberConfig = {
  event: ["product.created", "product.updated", "product.deleted"],
};
