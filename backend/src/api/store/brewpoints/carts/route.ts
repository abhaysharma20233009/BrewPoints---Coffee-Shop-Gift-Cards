import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { createBrewPointsCart } from "../../../../lib/services/cart-service";
import { sendBrewPointsError } from "../../../../lib/services/http-error-handler";

/**
 * POST /store/brewpoints/carts
 * Creates a fresh INR cart bound to the BrewPoints region & sales channel.
 */
export async function POST(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const cart = await createBrewPointsCart(req.scope);
    res.status(201).json({ cart });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
