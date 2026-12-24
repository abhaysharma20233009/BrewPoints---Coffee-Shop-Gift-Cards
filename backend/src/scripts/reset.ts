import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  BREWPOINTS_CONFIG,
  STARTING_INVENTORY,
} from "../lib/config/constants";
import { updateProductEligibilityWorkflow } from "../workflows/update-product-eligibility";
import { sharedIdempotencyGuard } from "../lib/domain/checkout/checkout-guard";

/**
 * Resets the BrewPoints database back to the clean starting inventory state so the
 * Demo Execution Scenario can be re-run cleanly from scratch.
 *
 * Actions performed:
 *  - Clears in-memory idempotency cache
 *  - Restores exact starting stock quantities for ESP (10), CAP (8), CLD (6), PRM (4), CKE (12)
 *  - Restores exact starting `accepts_gift_cards` flags (Yes for ESP/CAP/CLD/CKE, No for PRM)
 *  - Deletes any non-starting products added during live demos (e.g., Mocha / MOC)
 *
 * Usage:
 *   npm run reset
 */
export default async function resetBrewPoints({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const productModule = container.resolve(Modules.PRODUCT);
  const inventoryModule = container.resolve(Modules.INVENTORY);
  const stockLocationModule = container.resolve(Modules.STOCK_LOCATION);

  logger.info("🔄 Resetting BrewPoints inventory & eligibility to starting state...");

  sharedIdempotencyGuard.clear();

  const [stockLocation] = await stockLocationModule.listStockLocations({
    name: BREWPOINTS_CONFIG.DEFAULT_STOCK_LOCATION_NAME,
  });

  if (!stockLocation) {
    logger.warn("Stock location not found. Run `npm run seed` first.");
    return;
  }

  const startingByHandle = new Map(STARTING_INVENTORY.map((p) => [p.handle, p]));
  const allProducts = await productModule.listProducts({}, { relations: ["variants"] });

  for (const product of allProducts) {
    const expected = startingByHandle.get(product.handle);

    if (!expected) {
      // Remove extra products created during live demo checks (e.g. Mocha)
      await productModule.deleteProducts([product.id]);
      logger.info(`Removed demo product: ${product.title} (${product.handle})`);
      continue;
    }

    // Restore accepts_gift_cards flag
    await updateProductEligibilityWorkflow(container).run({
      input: {
        productId: product.id,
        acceptsGiftCards: expected.acceptsGiftCards,
        adminUserId: null,
      },
    });

    // Restore exact starting stock
    const { data: invItems } = await query.graph({
      entity: "inventory_item",
      fields: ["id", "sku"],
      filters: { sku: expected.sku },
    });

    const invItem = (invItems as Array<{ id: string; sku: string }>)[0];
    if (invItem) {
      const levels = await inventoryModule.listInventoryLevels({
        inventory_item_id: invItem.id,
        location_id: stockLocation.id,
      });
      if (levels.length > 0) {
        await inventoryModule.updateInventoryLevels([
          {
            id: levels[0].id,
            inventory_item_id: invItem.id,
            location_id: stockLocation.id,
            stocked_quantity: expected.stock,
          },
        ]);
      }
    }

    logger.info(
      `Restored ${expected.sku} (${expected.title}): stock=${expected.stock}, acceptsGiftCards=${expected.acceptsGiftCards ? "Yes" : "No"}`
    );
  }

  logger.info("✅ BrewPoints reset complete!");
}
