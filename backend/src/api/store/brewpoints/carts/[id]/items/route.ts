import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { BrewPointsError } from "../../../../../../lib/domain/errors";
import { addCartItemWithStockCheck } from "../../../../../../lib/services/cart-service";
import { sendBrewPointsError } from "../../../../../../lib/services/http-error-handler";

/**
 * POST /store/brewpoints/carts/:id/items
 * Body: { variant_id: string, quantity: number }
 */
export async function POST(
  req: MedusaRequest<{ variant_id?: string; quantity?: number }>,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = req.body as { variant_id?: string; quantity?: number } | undefined;
    if (!body?.variant_id || typeof body.variant_id !== "string") {
      throw new BrewPointsError("INVALID_INPUT", "variant_id is required.", 400);
    }
    
    const quantity = typeof body.quantity === "number" ? body.quantity : 1;
    const cart = await addCartItemWithStockCheck(
      req.scope,
      req.params.id,
      body.variant_id,
      quantity
    );
    console.log("hiiiii",cart);
    res.json({ cart });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
