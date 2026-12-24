import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { BrewPointsError } from "../../../../../../../lib/domain/errors";
import {
  removeCartItem,
  updateCartItemWithStockCheck,
} from "../../../../../../../lib/services/cart-service";
import { sendBrewPointsError } from "../../../../../../../lib/services/http-error-handler";

/**
 * POST /store/brewpoints/carts/:id/items/:lineItemId
 * Body: { quantity: number }
 */
export async function POST(
  req: MedusaRequest<{ quantity?: number }>,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = req.body as { quantity?: number } | undefined;
    if (typeof body?.quantity !== "number") {
      throw new BrewPointsError("INVALID_INPUT", "quantity is required.", 400);
    }
    const cart = await updateCartItemWithStockCheck(
      req.scope,
      req.params.id,
      req.params.lineItemId,
      body.quantity
    );
    res.json({ cart });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}

/**
 * DELETE /store/brewpoints/carts/:id/items/:lineItemId
 */
export async function DELETE(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const cart = await removeCartItem(
      req.scope,
      req.params.id,
      req.params.lineItemId
    );
    res.json({ cart });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
