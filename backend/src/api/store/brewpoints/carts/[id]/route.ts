import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { getEnrichedCart } from "../../../../../lib/services/cart-service";
import { sendBrewPointsError } from "../../../../../lib/services/http-error-handler";

/**
 * GET /store/brewpoints/carts/:id
 * Returns live cart state enriched with current eligibility & stock.
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const cart = await getEnrichedCart(req.scope, req.params.id);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({ cart });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
