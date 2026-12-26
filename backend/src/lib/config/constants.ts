import { loadEnv } from "@medusajs/framework/utils";

// Load backend/.env
loadEnv(process.env.NODE_ENV || "development", process.cwd());

// Read admin credentials after loading .env
const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  throw new Error(
    "ADMIN_EMAIL and ADMIN_PASSWORD must be defined in backend/.env"
  );
}

export const BREWPOINTS_CONFIG = {
  CURRENCY_CODE: "inr",
  CURRENCY_DISPLAY: "INR",
  DEFAULT_ACCEPTS_GIFT_CARDS: true,
  DEFAULT_REGION_NAME: "India",
  DEFAULT_COUNTRY_CODE: "in",
  DEFAULT_SALES_CHANNEL_NAME: "BrewPoints Storefront",
  DEFAULT_STOCK_LOCATION_NAME: "BrewPoints Cafe Counter",
  DEFAULT_SHIPPING_PROFILE_NAME: "Cafe Pickup",
  DEFAULT_ADMIN_EMAIL: adminEmail,
  DEFAULT_ADMIN_PASSWORD: adminPassword,
  SSE_HEARTBEAT_INTERVAL_MS: 15_000,
  PRODUCT_METADATA_ELIGIBILITY_KEY: "accepts_gift_cards",
  ORDER_METADATA_IDEMPOTENCY_KEY: "brewpoints_idempotency_key",
  ORDER_METADATA_GIFT_CARD_MASKED_KEY: "brewpoints_gift_card_masked",
  ORDER_METADATA_PAID_BY_CARD_KEY: "brewpoints_paid_by_card",
  ORDER_METADATA_PAID_SEPARATELY_KEY: "brewpoints_paid_separately",
  ORDER_METADATA_BALANCE_AFTER_KEY: "brewpoints_card_balance_after",
  REALTIME_EVENTS: {
    PRODUCT_ELIGIBILITY_CHANGED: "product.eligibility.changed",
    PRODUCT_CATALOG_CHANGED: "product.catalog.changed",
    CONNECTED: "connected",
    HEARTBEAT: "heartbeat",
  },
} as const;

export interface SeedProductDefinition {
  sku: string;
  title: string;
  handle: string;
  description: string;
  priceInr: number;
  stock: number;
  acceptsGiftCards: boolean;
}

export const STARTING_INVENTORY: readonly SeedProductDefinition[] = [
  {
    sku: "ESP",
    title: "Espresso",
    handle: "espresso",
    description: "Rich single-origin shot extracted with velvety golden crema.",
    priceInr: 100,
    stock: 10,
    acceptsGiftCards: true,
  },
  {
    sku: "CAP",
    title: "Cappuccino",
    handle: "cappuccino",
    description: "Balanced espresso crowned with silky steamed milk and microfoam.",
    priceInr: 180,
    stock: 8,
    acceptsGiftCards: true,
  },
  {
    sku: "CLD",
    title: "Cold Coffee",
    handle: "cold-coffee",
    description: "Chilled espresso blended smooth with cold milk and subtle sweetness.",
    priceInr: 250,
    stock: 6,
    acceptsGiftCards: true,
  },
  {
    sku: "PRM",
    title: "Premium Coffee",
    handle: "premium-coffee",
    description: "Small-batch reserve pour-over sourced from single-estate highlands.",
    priceInr: 350,
    stock: 4,
    acceptsGiftCards: false,
  },
  {
    sku: "CKE",
    title: "Chocolate Cookie",
    handle: "chocolate-cookie",
    description: "Warm bakery cookie studded with dark Belgian chocolate chunks.",
    priceInr: 80,
    stock: 12,
    acceptsGiftCards: true,
  },
] as const;
