import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { BrewPointsError } from "../../../../../../lib/domain/errors";
import { executeBrewPointsCheckout } from "../../../../../../lib/services/checkout-orchestrator";
import { sendBrewPointsError } from "../../../../../../lib/services/http-error-handler";

/**
 * POST /store/brewpoints/carts/:id/checkout
 * Body: {
 *   gift_card_code?: string,
 *   idempotency_key: string,
 *   customer_email?: string
 * }
 *
 * Idempotent, concurrency-safe checkout endpoint.
 * Re-verifies stock, eligibility, expiry, and balance right before debiting once.
 * Returns a receipt with ONLY the masked gift card code.
 */
export async function POST(
  req: MedusaRequest<{
    gift_card_code?: string;
    idempotency_key?: string;
    customer_email?: string;
  }>,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = req.body as
      | {
          gift_card_code?: string;
          idempotency_key?: string;
          customer_email?: string;
        }
      | undefined;

    const headerKey = req.headers["idempotency-key"];
    const idempotencyKey =
      (typeof body?.idempotency_key === "string" && body.idempotency_key) ||
      (typeof headerKey === "string" ? headerKey : "");
   console.log("key",idempotencyKey); 
    if (!idempotencyKey.trim()) {
      throw new BrewPointsError(
        "INVALID_INPUT",
        "idempotency_key is required to safely complete checkout.",
        400
      );
    }
    console.log("key2",idempotencyKey); 
    const receipt = await executeBrewPointsCheckout(req.scope, {
      cartId: req.params.id,
      giftCardCode: body?.gift_card_code ?? null,
      idempotencyKey,
      customerEmail: body?.customer_email,
    });
    console.log("key3",idempotencyKey);  
    res.status(receipt.replayed ? 200 : 201).json({ receipt });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
