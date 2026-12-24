import type { ExecArgs } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createApiKeysWorkflow,
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows";
import {
  BREWPOINTS_CONFIG,
  STARTING_INVENTORY,
} from "../lib/config/constants";
import { updateProductEligibilityWorkflow } from "../workflows/update-product-eligibility";

/**
 * Idempotent BrewPoints database seed script.
 *
 * Provisions:
 *  - Default Store currency: INR
 *  - Sales Channel: BrewPoints Storefront
 *  - Publishable API Key linked to sales channel
 *  - Region: India (INR, country: in, payment provider: pp_system_default)
 *  - Tax Region: India (0% rate for demo simplicity per spec)
 *  - Stock Location: BrewPoints Cafe Counter + Fulfillment set + Cafe Pickup shipping option
 *  - Admin user (`admin@brewpoints.local` / `supersecret`)
 *  - The 5 starting products (ESP, CAP, CLD, PRM, CKE) with exact INR prices, stock & gift card eligibility
 *
 * Usage:
 *   npm run seed
 */
export default async function seedBrewPoints({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const storeModule = container.resolve(Modules.STORE);
  const regionModule = container.resolve(Modules.REGION);
  const salesChannelModule = container.resolve(Modules.SALES_CHANNEL);
  const stockLocationModule = container.resolve(Modules.STOCK_LOCATION);
  const fulfillmentModule = container.resolve(Modules.FULFILLMENT);
  const apiKeyModule = container.resolve(Modules.API_KEY);
  const userModule = container.resolve(Modules.USER);
  const authModule = container.resolve(Modules.AUTH);
  const productModule = container.resolve(Modules.PRODUCT);
  const inventoryModule = container.resolve(Modules.INVENTORY);
  const link = container.resolve(ContainerRegistrationKeys.LINK);

  logger.info("☕ Starting BrewPoints database seed...");

  // 1. Sales Channel
  let [salesChannel] = await salesChannelModule.listSalesChannels({
    name: BREWPOINTS_CONFIG.DEFAULT_SALES_CHANNEL_NAME,
  });
  if (!salesChannel) {
    const { result } = await createSalesChannelsWorkflow(container).run({
      input: {
        salesChannelsData: [
          {
            name: BREWPOINTS_CONFIG.DEFAULT_SALES_CHANNEL_NAME,
            description: "Primary BrewPoints digital coffee storefront",
          },
        ],
      },
    });
    salesChannel = result[0];
    logger.info(`Created sales channel: ${salesChannel.name}`);
  }

  // 2. Store default currency -> INR
  const [store] = await storeModule.listStores();
  if (store) {
    await updateStoresWorkflow(container).run({
      input: {
        selector: { id: store.id },
        update: {
          name: "BrewPoints Coffee Shop",
          default_sales_channel_id: salesChannel.id,
          supported_currencies: [
            {
              currency_code: BREWPOINTS_CONFIG.CURRENCY_CODE,
              is_default: true,
            },
          ],
        },
      },
    });
    logger.info("Configured store default currency: INR");
  }

  // 3. Publishable API Key
  let [publishableKey] = await apiKeyModule.listApiKeys({
    title: "BrewPoints Storefront Key",
    type: "publishable",
  });
  if (!publishableKey) {
    const { result } = await createApiKeysWorkflow(container).run({
      input: {
        api_keys: [
          {
            title: "BrewPoints Storefront Key",
            type: "publishable",
            created_by: "",
          },
        ],
      },
    });
    publishableKey = result[0];
    await linkSalesChannelsToApiKeyWorkflow(container).run({
      input: {
        id: publishableKey.id,
        add: [salesChannel.id],
      },
    });
  }
  logger.info(`Publishable API Key ready: ${publishableKey.token}`);

  // 4. Region (India / INR)
  let [region] = await regionModule.listRegions({
    name: BREWPOINTS_CONFIG.DEFAULT_REGION_NAME,
  });
  if (!region) {
    const { result } = await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name: BREWPOINTS_CONFIG.DEFAULT_REGION_NAME,
            currency_code: BREWPOINTS_CONFIG.CURRENCY_CODE,
            countries: [BREWPOINTS_CONFIG.DEFAULT_COUNTRY_CODE],
            payment_providers: ["pp_system_default"],
          },
        ],
      },
    });
    region = result[0];
    logger.info(`Created region: ${region.name} (${region.currency_code})`);
  }

  // 5. Tax Region (0% tax for demo simplicity)
  try {
    await createTaxRegionsWorkflow(container).run({
      input: [{ country_code: BREWPOINTS_CONFIG.DEFAULT_COUNTRY_CODE, provider_id: "tp_system" }],
    });
  } catch {
    // Already exists
  }

  // 6. Stock Location
  let [stockLocation] = await stockLocationModule.listStockLocations({
    name: BREWPOINTS_CONFIG.DEFAULT_STOCK_LOCATION_NAME,
  });
  if (!stockLocation) {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: {
        locations: [
          {
            name: BREWPOINTS_CONFIG.DEFAULT_STOCK_LOCATION_NAME,
            address: {
              city: "Bengaluru",
              country_code: "IN",
              address_1: "12 Roastery Lane, Indiranagar",
            },
          },
        ],
      },
    });
    stockLocation = result[0];

    await linkSalesChannelsToStockLocationWorkflow(container).run({
      input: {
        id: stockLocation.id,
        add: [salesChannel.id],
      },
    });

    try {
      await link.create({
        [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation.id },
        [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
      });
    } catch {
      // Link may already exist
    }
    logger.info(`Created stock location: ${stockLocation.name}`);
  }

  // 7. Shipping Profile & Zero-Cost Pickup Option (ignores shipping per spec)
  let [shippingProfile] = await fulfillmentModule.listShippingProfiles({
    type: "default",
  });
  if (!shippingProfile) {
    const { result } = await createShippingProfilesWorkflow(container).run({
      input: {
        data: [
          {
            name: BREWPOINTS_CONFIG.DEFAULT_SHIPPING_PROFILE_NAME,
            type: "default",
          },
        ],
      },
    });
    shippingProfile = result[0];
  }

  const existingFulfillmentSets = await fulfillmentModule.listFulfillmentSets({
    name: "BrewPoints Counter Pickup",
  });
  if (existingFulfillmentSets.length === 0) {
    const fulfillmentSet = await fulfillmentModule.createFulfillmentSets({
      name: "BrewPoints Counter Pickup",
      type: "shipping",
      service_zones: [
        {
          name: "India",
          geo_zones: [
            {
              country_code: BREWPOINTS_CONFIG.DEFAULT_COUNTRY_CODE,
              type: "country",
            },
          ],
        },
      ],
    });

    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation.id },
      [Modules.FULFILLMENT]: { fulfillment_set_id: fulfillmentSet.id },
    });

    await createShippingOptionsWorkflow(container).run({
      input: [
        {
          name: "Cafe Pickup (Free)",
          price_type: "flat",
          provider_id: "manual_manual",
          service_zone_id: fulfillmentSet.service_zones[0].id,
          shipping_profile_id: shippingProfile.id,
          type: {
            label: "Pickup",
            description: "Pick up fresh at the BrewPoints counter",
            code: "pickup",
          },
          prices: [
            { currency_code: BREWPOINTS_CONFIG.CURRENCY_CODE, amount: 0 },
            { region_id: region.id, amount: 0 },
          ],
          rules: [
            { attribute: "enabled_in_store", value: "true", operator: "eq" },
            { attribute: "is_return", value: "false", operator: "eq" },
          ],
        },
      ],
    });
    logger.info("Created zero-cost Cafe Pickup shipping option");
  }

  // 8. Admin User
  const adminEmail = BREWPOINTS_CONFIG.DEFAULT_ADMIN_EMAIL;
  const adminPassword = BREWPOINTS_CONFIG.DEFAULT_ADMIN_PASSWORD;
  const existingUsers = await userModule.listUsers({ email: adminEmail });
  if (existingUsers.length === 0) {
    const user = await userModule.createUsers({
      email: adminEmail,
      first_name: "BrewPoints",
      last_name: "Owner",
    });

    const authResult = await authModule.register("emailpass", {
      body: { email: adminEmail, password: adminPassword },
    });

    if (authResult.authIdentity?.id) {
      await authModule.updateAuthIdentities({
        id: authResult.authIdentity.id,
        app_metadata: { user_id: user.id },
      });
    }
    logger.info(`Created Admin user: ${adminEmail}`);
  } else {
    logger.info(`Admin user already exists: ${adminEmail}`);
  }

  // 9. Seed the 5 starting products
  for (const item of STARTING_INVENTORY) {
    const existingProducts = await productModule.listProducts(
      { handle: item.handle },
      { relations: ["variants"] }
    );

    let productId: string;

    if (existingProducts.length === 0) {
      const { result } = await createProductsWorkflow(container).run({
        input: {
          products: [
            {
              title: item.title,
              handle: item.handle,
              description: item.description,
              status: ProductStatus.PUBLISHED,
              shipping_profile_id: shippingProfile.id,
              sales_channels: [{ id: salesChannel.id }],
              metadata: {
                [BREWPOINTS_CONFIG.PRODUCT_METADATA_ELIGIBILITY_KEY]:
                  item.acceptsGiftCards,
              },
              options: [{ title: "Size", values: ["Standard"] }],
              variants: [
                {
                  title: "Standard",
                  sku: item.sku,
                  manage_inventory: true,
                  allow_backorder: false,
                  options: { Size: "Standard" },
                  prices: [
                    {
                      currency_code: BREWPOINTS_CONFIG.CURRENCY_CODE,
                      amount: item.priceInr,
                    },
                  ],
                },
              ],
            },
          ],
        },
      });
      productId = result[0].id;
      logger.info(`Created product: ${item.sku} — ${item.title} (₹${item.priceInr})`);
    } else {
      productId = existingProducts[0].id;
      logger.info(`Product already exists: ${item.sku} — ${item.title}`);
    }

    // Set gift card eligibility via workflow (creates linked extension record + mirrors metadata)
    await updateProductEligibilityWorkflow(container).run({
      input: {
        productId,
        acceptsGiftCards: item.acceptsGiftCards,
        adminUserId: null,
      },
    });

    // Ensure exact inventory level at BrewPoints Cafe Counter
    const { data: invItems } = await query.graph({
      entity: "inventory_item",
      fields: ["id", "sku"],
      filters: { sku: item.sku },
    });

    const invItem = (invItems as Array<{ id: string; sku: string }>)[0];
    if (invItem) {
      const existingLevels = await inventoryModule.listInventoryLevels({
        inventory_item_id: invItem.id,
        location_id: stockLocation.id,
      });

      if (existingLevels.length === 0) {
        await createInventoryLevelsWorkflow(container).run({
          input: {
            inventory_levels: [
              {
                inventory_item_id: invItem.id,
                location_id: stockLocation.id,
                stocked_quantity: item.stock,
              },
            ],
          },
        });
      } else {
        await inventoryModule.updateInventoryLevels([
          {
            id: existingLevels[0].id,
            inventory_item_id: invItem.id,
            location_id: stockLocation.id,
            stocked_quantity: item.stock,
          },
        ]);
      }
      logger.info(
        `  ↳ Stock set: ${item.stock} | Accepts Gift Cards: ${item.acceptsGiftCards ? "Yes" : "No"}`
      );
    }
  }

  logger.info("✅ BrewPoints seed complete!");
  logger.info(`   Admin URL:        http://localhost:9000/app`);
  logger.info(`   Admin Email:      ${adminEmail}`);
  logger.info(`   Admin Password:   ${adminPassword}`);
  logger.info(`   Publishable Key:  ${publishableKey.token}`);
}
