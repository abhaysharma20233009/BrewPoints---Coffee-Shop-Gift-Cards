import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { GIFT_CARD_ELIGIBILITY_MODULE } from "../../../../../modules/gift-card-eligibility";
import type GiftCardEligibilityModuleService from "../../../../../modules/gift-card-eligibility/service";
import { updateProductEligibilityWorkflow } from "../../../../../workflows/update-product-eligibility";
import { BREWPOINTS_CONFIG } from "../../../../../lib/config/constants";
import { BrewPointsError } from "../../../../../lib/domain/errors";
import { sendBrewPointsError } from "../../../../../lib/services/http-error-handler";

/**
 * GET /admin/products/:id/gift-card-eligibility
 * Protected by Medusa Admin authentication middleware.
 */
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const productId = req.params.id;
    if (!productId) {
      throw new BrewPointsError("INVALID_INPUT", "Product ID is required.", 400);
    }

    const eligibilityService: GiftCardEligibilityModuleService = req.scope.resolve(
      GIFT_CARD_ELIGIBILITY_MODULE
    );
    const records = await eligibilityService.listProductGiftCardEligibilities({
      product_id: productId,
    });

    const record = records[0];
    res.json({
      product_id: productId,
      accepts_gift_cards:
        record?.accepts_gift_cards ?? BREWPOINTS_CONFIG.DEFAULT_ACCEPTS_GIFT_CARDS,
      updated_at: record?.updated_at ?? null,
    });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}

/**
 * POST /admin/products/:id/gift-card-eligibility
 * Body: { accepts_gift_cards: boolean }
 * Protected by Medusa Admin authentication middleware.
 * Persists the setting and pushes an instant SSE event to all connected storefronts.
 */
export async function POST(
  req: AuthenticatedMedusaRequest<{ accepts_gift_cards?: unknown }>,
  res: MedusaResponse
): Promise<void> {
  try {
    const productId = req.params.id;
    if (!productId) {
      throw new BrewPointsError("INVALID_INPUT", "Product ID is required.", 400);
    }

    const body = req.body as { accepts_gift_cards?: unknown } | undefined;
    if (typeof body?.accepts_gift_cards !== "boolean") {
      throw new BrewPointsError(
        "INVALID_INPUT",
        "accepts_gift_cards must be a boolean value.",
        400
      );
    }

    const adminUserId = req.auth_context?.actor_id ?? null;

    const { result } = await updateProductEligibilityWorkflow(req.scope).run({
      input: {
        productId,
        acceptsGiftCards: body.accepts_gift_cards,
        adminUserId,
      },
    });

    res.json({
      product_id: result.product_id,
      accepts_gift_cards: result.accepts_gift_cards,
      updated_at: result.updated_at,
    });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
