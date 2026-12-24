import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { BREWPOINTS_CONFIG } from "../../../../lib/config/constants";
import { listStorefrontCatalog } from "../../../../lib/services/catalog-service";
import { sendBrewPointsError } from "../../../../lib/services/http-error-handler";

/**
 * GET /store/brewpoints/products
 * Exposes published products with INR unit price, live stock quantity, and
 * `acceptsGiftCards` from the extended Product Module.
 * Never leaks private Admin gift card notes.
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const products = await listStorefrontCatalog(req.scope);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json({
      products,
      currencyCode: BREWPOINTS_CONFIG.CURRENCY_CODE,
    });
  } catch (err) {
    sendBrewPointsError(res, err);
  }
}
