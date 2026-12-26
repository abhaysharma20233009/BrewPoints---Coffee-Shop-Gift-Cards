import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import { GIFT_CARD_ELIGIBILITY_MODULE } from "../../modules/gift-card-eligibility";
import type GiftCardEligibilityModuleService from "../../modules/gift-card-eligibility/service";
import { BREWPOINTS_CONFIG } from "../config/constants";

export interface StoreCatalogProductDTO {
  id: string;
  variantId: string;
  sku: string | null;
  title: string;
  handle: string;
  description: string | null;
  unitPrice: number;
  currencyCode: string;
  stockQuantity: number;
  inStock: boolean;
  acceptsGiftCards: boolean;
  thumbnail: string | null;
  images: {
  id: string;
  url: string;
}[];
}

/**
 * Queries Medusa's Product Module, Pricing Module, Inventory Module, and our linked
 * `giftCardEligibility` extension to produce a single authoritative storefront catalog.
 *
 * Never hardcodes product names, prices, or stock — everything comes straight from PostgreSQL.
 */
export async function listStorefrontCatalog(
  container: MedusaContainer
): Promise<StoreCatalogProductDTO[]> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const eligibilityService: GiftCardEligibilityModuleService = container.resolve(
    GIFT_CARD_ELIGIBILITY_MODULE
  );
  const inventoryService = container.resolve(Modules.INVENTORY);

  const { data: products } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "title",
      "handle",
      "description",
      "status",
      "thumbnail",
      "metadata",
      "variants.id",
      "variants.sku",
      "variants.title",
      "variants.manage_inventory",
      "variants.inventory_items.inventory_item_id",
      "variants.prices.amount",
      "variants.prices.currency_code",
    ],
    filters: {
      status: "published",
    },
  });

  const productIds = (products as Array<{ id: string }>).map((p) => p.id);
  const knex = container.resolve(
  ContainerRegistrationKeys.PG_CONNECTION
);

const imageRows = productIds.length
  ? await knex("image")
      .select("id", "product_id", "url")
      .whereIn("product_id", productIds)
  : [];

  const imagesByProduct = new Map<
  string,
  { id: string; url: string }[]
>();

for (const image of imageRows) {
  const images = imagesByProduct.get(image.product_id) ?? [];

  images.push({
    id: image.id,
    url: image.url,
  });

  imagesByProduct.set(image.product_id, images);
}
  const eligibilityMap = await eligibilityService.getEligibilityMap(productIds);

  // Batch fetch inventory levels for every variant inventory item
  const inventoryItemIds = new Set<string>();
  for (const product of products as Array<any>) {
    for (const variant of product.variants ?? []) {
      for (const linkItem of variant.inventory_items ?? []) {
        if (linkItem?.inventory_item_id) {
          inventoryItemIds.add(linkItem.inventory_item_id);
        }
      }
    }
  }

  const stockByInventoryItem = new Map<string, number>();
  if (inventoryItemIds.size > 0) {
    const levels = await inventoryService.listInventoryLevels({
      inventory_item_id: Array.from(inventoryItemIds),
    });

    for (const level of levels) {
      const available =
        Number(level.stocked_quantity ?? 0) - Number(level.reserved_quantity ?? 0);
      const current = stockByInventoryItem.get(level.inventory_item_id) ?? 0;
      stockByInventoryItem.set(level.inventory_item_id, current + Math.max(0, available));
    }
  }

  const catalog: StoreCatalogProductDTO[] = [];

  for (const product of products as Array<any>) {
    const primaryVariant = product.variants?.[0];
    if (!primaryVariant) continue;

    const prices: Array<{ amount: number; currency_code: string }> =
      primaryVariant.prices ?? [];
    const inrPrice =
      prices.find(
        (p) => p.currency_code?.toLowerCase() === BREWPOINTS_CONFIG.CURRENCY_CODE
      ) ?? prices[0];

    const unitPrice = Number(inrPrice?.amount ?? 0);
    const currencyCode = (
      inrPrice?.currency_code ?? BREWPOINTS_CONFIG.CURRENCY_CODE
    ).toLowerCase();

    let stockQuantity = 0;
    const invLinks: Array<{ inventory_item_id?: string }> =
      primaryVariant.inventory_items ?? [];
    if (invLinks.length > 0 && primaryVariant.manage_inventory !== false) {
      for (const invLink of invLinks) {
        if (invLink.inventory_item_id) {
          stockQuantity += stockByInventoryItem.get(invLink.inventory_item_id) ?? 0;
        }
      }
    } else if (primaryVariant.manage_inventory === false) {
      stockQuantity = 999;
    }

    const acceptsGiftCards =
      eligibilityMap.get(product.id) ?? BREWPOINTS_CONFIG.DEFAULT_ACCEPTS_GIFT_CARDS;

    catalog.push({
      id: product.id,
      variantId: primaryVariant.id,
      sku: primaryVariant.sku ?? null,
      title: product.title,
      handle: product.handle,
      description: product.description ?? null,
      unitPrice,
      currencyCode,
      stockQuantity,
      inStock: stockQuantity > 0,
      acceptsGiftCards,
      thumbnail: product.thumbnail ?? null,
      images: imagesByProduct.get(product.id) ?? [],
    });
  }

  return catalog;
}

/**
 * Resolves live available stock for a set of Medusa variant IDs directly from Inventory Module.
 */
export async function getVariantStockMap(
  container: MedusaContainer,
  variantIds: string[]
): Promise<Map<string, number>> {
  const uniqueIds = [...new Set(variantIds.filter(Boolean))];
  const result = new Map<string, number>();
  if (uniqueIds.length === 0) return result;

  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const inventoryService = container.resolve(Modules.INVENTORY);

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["id", "manage_inventory", "inventory_items.inventory_item_id"],
    filters: { id: uniqueIds },
  });

  const itemIds = new Set<string>();
  for (const variant of variants as Array<any>) {
    for (const inv of variant.inventory_items ?? []) {
      if (inv?.inventory_item_id) {
        itemIds.add(inv.inventory_item_id);
      }
    }
  }

  const stockByItem = new Map<string, number>();
  if (itemIds.size > 0) {
    const levels = await inventoryService.listInventoryLevels({
      inventory_item_id: Array.from(itemIds),
    });
    for (const level of levels) {
      const available =
        Number(level.stocked_quantity ?? 0) - Number(level.reserved_quantity ?? 0);
      stockByItem.set(
        level.inventory_item_id,
        (stockByItem.get(level.inventory_item_id) ?? 0) + Math.max(0, available)
      );
    }
  }

  for (const variant of variants as Array<any>) {
    if (variant.manage_inventory === false) {
      result.set(variant.id, 999);
      continue;
    }
    let total = 0;
    for (const inv of variant.inventory_items ?? []) {
      if (inv?.inventory_item_id) {
        total += stockByItem.get(inv.inventory_item_id) ?? 0;
      }
    }
    result.set(variant.id, total);
  }

  return result;
}
