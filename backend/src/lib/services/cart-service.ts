import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  addToCartWorkflow,
  createCartWorkflow,
  deleteLineItemsWorkflow,
  updateLineItemInCartWorkflow,
} from "@medusajs/medusa/core-flows";
import { GIFT_CARD_ELIGIBILITY_MODULE } from "../../modules/gift-card-eligibility";
import type GiftCardEligibilityModuleService from "../../modules/gift-card-eligibility/service";
import { BREWPOINTS_CONFIG } from "../config/constants";
import {
  createDefaultEligibilityEvaluator,
  EligibilityCartItem,
  IneligibleItemDetail,
} from "../domain/eligibility";
import { BrewPointsError } from "../domain/errors";
import { getVariantStockMap } from "./catalog-service";

export interface StoreCartItemDTO {
  lineItemId: string;
  productId: string;
  variantId: string;
  sku: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  acceptsGiftCards: boolean;
  stockQuantity: number;
}

export interface StoreCartDTO {
  id: string;
  currencyCode: string;
  regionId: string;
  items: StoreCartItemDTO[];
  itemCount: number;
  subtotal: number;
  giftCardEligible: boolean;
  ineligibleItems: IneligibleItemDetail[];
  ineligibilityMessage: string | null;
}

async function resolveDefaultRegionAndChannel(container: MedusaContainer) {
  const regionModule = container.resolve(Modules.REGION);
  const salesChannelModule = container.resolve(Modules.SALES_CHANNEL);

  const regions = await regionModule.listRegions({});
  const inrRegion =
    regions.find(
      (r) => r.currency_code?.toLowerCase() === BREWPOINTS_CONFIG.CURRENCY_CODE
    ) ?? regions[0];

  if (!inrRegion) {
    throw new BrewPointsError(
      "CHECKOUT_FAILED",
      "Store region is not configured yet. Run the seed script first.",
      500
    );
  }

  const channels = await salesChannelModule.listSalesChannels({
    name: BREWPOINTS_CONFIG.DEFAULT_SALES_CHANNEL_NAME,
  });
  const salesChannel = channels[0] ?? (await salesChannelModule.listSalesChannels({}))[0];

  return {
    regionId: inrRegion.id,
    currencyCode: inrRegion.currency_code.toLowerCase(),
    salesChannelId: salesChannel?.id,
  };
}

/**
 * Loads a Medusa cart and enriches every line item with authoritative, real-time
 * `acceptsGiftCards` eligibility (from `giftCardEligibility` module) and live stock
 * (from Medusa Inventory Module).
 */
export async function getEnrichedCart(
  container: MedusaContainer,
  cartId: string
): Promise<StoreCartDTO> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const eligibilityService: GiftCardEligibilityModuleService = container.resolve(
    GIFT_CARD_ELIGIBILITY_MODULE
  );

  const { data: carts } = await query.graph({
    entity: "cart",
    fields: [
      "id",
      "currency_code",
      "region_id",
      "completed_at",
      "items.id",
      "items.title",
      "items.quantity",
      "items.unit_price",
      "items.product_id",
      "items.variant_id",
      "items.variant_sku",
      "items.product_title",
    ],
    filters: { id: cartId },
  });

  const cart = (carts as Array<any>)[0];
  if (!cart) {
    throw new BrewPointsError("CART_NOT_FOUND", "Cart not found.", 404);
  }

  const rawItems: Array<any> = cart.items ?? [];
  const productIds = rawItems.map((i) => i.product_id).filter(Boolean);
  const variantIds = rawItems.map((i) => i.variant_id).filter(Boolean);

  const [eligibilityMap, stockMap] = await Promise.all([
    eligibilityService.getEligibilityMap(productIds),
    getVariantStockMap(container, variantIds),
  ]);

  const items: StoreCartItemDTO[] = rawItems.map((item) => {
    const unitPrice = Math.round(Number(item.unit_price ?? 0));
    const quantity = Number(item.quantity ?? 0);
    const acceptsGiftCards =
      eligibilityMap.get(item.product_id) ??
      BREWPOINTS_CONFIG.DEFAULT_ACCEPTS_GIFT_CARDS;
    const stockQuantity = stockMap.get(item.variant_id) ?? 0;

    return {
      lineItemId: item.id,
      productId: item.product_id,
      variantId: item.variant_id,
      sku: item.variant_sku ?? null,
      title: item.product_title || item.title,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity,
      acceptsGiftCards,
      stockQuantity,
    };
  });

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const eligibilityItems: EligibilityCartItem[] = items.map((i) => ({
    lineItemId: i.lineItemId,
    productId: i.productId,
    variantId: i.variantId,
    sku: i.sku,
    title: i.title,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    acceptsGiftCards: i.acceptsGiftCards,
  }));

  const evaluator = createDefaultEligibilityEvaluator();
  const report =
    items.length === 0
      ? { eligible: true, ineligibleItems: [], summaryMessage: null }
      : evaluator.evaluate({
          items: eligibilityItems,
          evaluatedAt: new Date(),
        });

  return {
    id: cart.id,
    currencyCode: (cart.currency_code || BREWPOINTS_CONFIG.CURRENCY_CODE).toLowerCase(),
    regionId: cart.region_id,
    items,
    itemCount,
    subtotal,
    giftCardEligible: report.eligible,
    ineligibleItems: report.ineligibleItems,
    ineligibilityMessage: report.summaryMessage,
  };
}

export async function createBrewPointsCart(
  container: MedusaContainer
): Promise<StoreCartDTO> {
  const { regionId, currencyCode, salesChannelId } =
    await resolveDefaultRegionAndChannel(container);

  const { result: cart } = await createCartWorkflow(container).run({
    input: {
      region_id: regionId,
      currency_code: currencyCode,
      ...(salesChannelId ? { sales_channel_id: salesChannelId } : {}),
    },
  });

  return getEnrichedCart(container, cart.id);
}

export async function addCartItemWithStockCheck(
  container: MedusaContainer,
  cartId: string,
  variantId: string,
  quantity: number
): Promise<StoreCartDTO> {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new BrewPointsError(
      "INVALID_INPUT",
      "Quantity must be a positive whole number.",
      400
    );
  }

  const currentCart = await getEnrichedCart(container, cartId);
  const stockMap = await getVariantStockMap(container, [variantId]);
  const availableStock = stockMap.get(variantId);
  console.log("cartsss",currentCart,stockMap,availableStock);
  if (availableStock === undefined) {
    throw new BrewPointsError(
      "PRODUCT_UNAVAILABLE",
      "This product is no longer available.",
      404
    );
  }

  const existingItem = currentCart.items.find((i) => i.variantId === variantId);
  const targetQty = (existingItem?.quantity ?? 0) + quantity;

  if (targetQty > availableStock) {
    throw new BrewPointsError(
      "INSUFFICIENT_STOCK",
      availableStock === 0
        ? "This item is currently out of stock."
        : `Only ${availableStock} in stock.`,
      400,
      { variantId, requested: targetQty, available: availableStock }
    );
  }

  await addToCartWorkflow(container).run({
    input: {
      cart_id: cartId,
      items: [{ variant_id: variantId, quantity }],
    },
  });
  
  return getEnrichedCart(container, cartId);
}

export async function updateCartItemWithStockCheck(
  container: MedusaContainer,
  cartId: string,
  lineItemId: string,
  quantity: number
): Promise<StoreCartDTO> {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new BrewPointsError(
      "INVALID_INPUT",
      "Quantity must be a non-negative whole number.",
      400
    );
  }

  if (quantity === 0) {
    return removeCartItem(container, cartId, lineItemId);
  }

  const currentCart = await getEnrichedCart(container, cartId);
  const item = currentCart.items.find((i) => i.lineItemId === lineItemId);
  if (!item) {
    throw new BrewPointsError("PRODUCT_UNAVAILABLE", "Cart item not found.", 404);
  }

  if (quantity > item.stockQuantity) {
    throw new BrewPointsError(
      "INSUFFICIENT_STOCK",
      `Only ${item.stockQuantity} of ${item.title} available in stock.`,
      400,
      { lineItemId, requested: quantity, available: item.stockQuantity }
    );
  }

  await updateLineItemInCartWorkflow(container).run({
    input: {
      cart_id: cartId,
      item_id: lineItemId,
      update: { quantity },
    },
  });

  return getEnrichedCart(container, cartId);
}

export async function removeCartItem(
  container: MedusaContainer,
  cartId: string,
  lineItemId: string
): Promise<StoreCartDTO> {
  await deleteLineItemsWorkflow(container).run({
    input: {
      cart_id: cartId,
      ids: [lineItemId],
    },
  });

  return getEnrichedCart(container, cartId);
}
