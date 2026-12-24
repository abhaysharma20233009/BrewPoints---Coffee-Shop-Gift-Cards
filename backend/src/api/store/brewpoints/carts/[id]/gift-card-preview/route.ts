import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { BrewPointsError } from "../../../../../../lib/domain/errors";
import { previewGiftCardOnCart } from "../../../../../../lib/services/gift-card-service";
import { sendBrewPointsError } from "../../../../../../lib/services/http-error-handler";

/**
 * POST /store/brewpoints/carts/:id/gift-card-preview
 * Body: { code: string }
 *
 * Read-only preview endpoint!
 * Returns server-computed subtotal, amount covered by card, amount still due,
 * projected card balance, and masked code.
 * NEVER deducts funds, NEVER mutates cart credit lines, NEVER exposes admin notes.
 */
export async function POST(
  req: MedusaRequest<{ code?: string }>,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = req.body as { code?: string } | undefined;
    if (!body?.code || typeof body.code !== "string") {
      throw new BrewPointsError(
        "GIFT_CARD_CODE_REQUIRED",
        "Please enter a gift card code.",
        400
      );
    }

    const preview = await previewGiftCardOnCart(
      req.scope,
      req.params.id,
      body.code
    );

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json(preview);
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
