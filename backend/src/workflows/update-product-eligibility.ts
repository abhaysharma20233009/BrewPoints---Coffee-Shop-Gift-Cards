import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { Modules } from "@medusajs/framework/utils";
import { GIFT_CARD_ELIGIBILITY_MODULE } from "../modules/gift-card-eligibility";
import type GiftCardEligibilityModuleService from "../modules/gift-card-eligibility/service";
import { BREWPOINTS_CONFIG } from "../lib/config/constants";
import { realtimeEventBus } from "../lib/domain/events/realtime-event-bus";

export interface UpdateProductEligibilityInput {
  productId: string;
  acceptsGiftCards: boolean;
  adminUserId?: string | null;
}

const upsertEligibilityStep = createStep(
  "upsert-product-gift-card-eligibility",
  async (input: UpdateProductEligibilityInput, { container }) => {
    const eligibilityService: GiftCardEligibilityModuleService = container.resolve(
      GIFT_CARD_ELIGIBILITY_MODULE
    );
    const productModule = container.resolve(Modules.PRODUCT);
    const link = container.resolve("link");

    const existingList = await eligibilityService.listProductGiftCardEligibilities({
      product_id: input.productId,
    });
    const hadPrevious = existingList.length > 0;
    const previousValue = hadPrevious ? existingList[0].accepts_gift_cards : null;

    const record = await eligibilityService.setProductEligibility(
      input.productId,
      input.acceptsGiftCards,
      input.adminUserId ?? null
    );

    if (!hadPrevious) {
      try {
        await link.create({
          [Modules.PRODUCT]: { product_id: input.productId },
          [GIFT_CARD_ELIGIBILITY_MODULE]: {
            product_gift_card_eligibility_id: record.id,
          },
        });
      } catch {
        // Ignore if link was already established
      }
    }

    // Mirror onto product metadata so standard Admin Product queries also expose it
    const product = await productModule.retrieveProduct(input.productId, {
      relations: ["variants"],
    });
    const currentMetadata = (product.metadata ?? {}) as Record<string, unknown>;
    await productModule.updateProducts(input.productId, {
      metadata: {
        ...currentMetadata,
        [BREWPOINTS_CONFIG.PRODUCT_METADATA_ELIGIBILITY_KEY]: input.acceptsGiftCards,
      },
    });

    return new StepResponse(
      {
        record,
        productTitle: product.title,
        productSku: product.variants?.[0]?.sku ?? null,
      },
      {
        productId: input.productId,
        hadPrevious,
        previousValue,
      }
    );
  },
  async (compensation, { container }) => {
    if (!compensation) return;
    const eligibilityService: GiftCardEligibilityModuleService = container.resolve(
      GIFT_CARD_ELIGIBILITY_MODULE
    );
    if (compensation.hadPrevious && compensation.previousValue !== null) {
      await eligibilityService.setProductEligibility(
        compensation.productId,
        compensation.previousValue,
        null
      );
    }
  }
);

const publishEligibilityChangeStep = createStep(
  "publish-eligibility-change-sse",
  async (
    input: {
      productId: string;
      sku: string | null;
      title: string;
      acceptsGiftCards: boolean;
    }
  ) => {
    realtimeEventBus.publish({
      type: BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_ELIGIBILITY_CHANGED,
      productId: input.productId,
      sku: input.sku,
      title: input.title,
      acceptsGiftCards: input.acceptsGiftCards,
      timestamp: new Date().toISOString(),
    });
    return new StepResponse({ published: true });
  }
);

/**
 * Compensatable Medusa workflow for updating a product's `Accepts gift cards` setting.
 * Updates the linked extension table, mirrors metadata, and broadcasts a live SSE event.
 */
export const updateProductEligibilityWorkflow = createWorkflow(
  "update-product-gift-card-eligibility",
  function (input: UpdateProductEligibilityInput) {
    const upserted = upsertEligibilityStep(input);

    publishEligibilityChangeStep({
      productId: input.productId,
      sku: upserted.productSku,
      title: upserted.productTitle,
      acceptsGiftCards: input.acceptsGiftCards,
    });

    return new WorkflowResponse(upserted.record);
  }
);
