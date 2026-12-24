import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { createGiftCardsWorkflow } from "@medusajs/loyalty-plugin/workflows";
import {
  addCartItemWithStockCheck,
  createBrewPointsCart,
  getEnrichedCart,
} from "../../src/lib/services/cart-service";
import { listStorefrontCatalog } from "../../src/lib/services/catalog-service";
import { executeBrewPointsCheckout } from "../../src/lib/services/checkout-orchestrator";
import {
  getStoreCreditBalance,
  previewGiftCardOnCart,
} from "../../src/lib/services/gift-card-service";
import { Clock } from "../../src/lib/domain/checkout/gift-card-utils";
import { updateProductEligibilityWorkflow } from "../../src/workflows/update-product-eligibility";
import seedBrewPoints from "../../src/scripts/seed";

class TestClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return new Date(this.current.getTime());
  }
  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

jest.setTimeout(120_000);

medusaIntegrationTestRunner({
  testSuite: ({ getContainer }) => {
    describe("BrewPoints Gift Cards — End-to-End Integration Tests", () => {
      let productsBySku: Map<string, { id: string; variantId: string; title: string }>;

      beforeEach(async () => {
        const container = getContainer();
        await seedBrewPoints({ container, args: [] });
        const catalog = await listStorefrontCatalog(container);
        productsBySku = new Map(
          catalog.map((p) => [
            p.sku || "",
            { id: p.id, variantId: p.variantId, title: p.title },
          ])
        );
      });

      async function issueCard(value: number, expiresAt: Date | null, note: string) {
        const container = getContainer();
        const code = `BP-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
        const { result } = await createGiftCardsWorkflow(container).run({
          input: [
            {
              code,
              value,
              currency_code: "inr",
              expires_at: expiresAt ? expiresAt.toISOString() : null,
              reference_id: null,
              reference: null,
              line_item_id: "",
              customer_id: null,
              metadata: { brewpoints_note: note },
            },
          ],
        });
        const card = result[0];
        const loyaltyModule = container.resolve("loyalty") as {
          updateGiftCards: (data: { id: string; note: string }) => Promise<unknown>;
        };
        await loyaltyModule.updateGiftCards({ id: card.id, note });
        const query = container.resolve("query");
        const { data: links } = await query.graph({
          entity: "gift_card_store_credit_account",
          fields: ["gift_card_id", "store_credit_account_id"],
          filters: { gift_card_id: card.id },
        });
        return {
          id: card.id,
          code: card.code,
          storeCreditAccountId: links[0].store_credit_account_id as string,
        };
      }

      it("executes the full 5-step Demo Execution Scenario with exact totals & stock", async () => {
        const container = getContainer();
        const cardA = await issueCard(500, null, "Standard — customer gift");
        const thirtyDays = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const cardB = await issueCard(250, thirtyDays, "Promotional — welcome offer");

        // Step 1: 2x CAP + 1x CKE (₹440) with Card A -> Paid ₹440 by card, ₹0 separate, A: ₹60
        const cart1 = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart1.id, productsBySku.get("CAP")!.variantId, 2);
        await addCartItemWithStockCheck(container, cart1.id, productsBySku.get("CKE")!.variantId, 1);

        const receipt1 = await executeBrewPointsCheckout(container, {
          cartId: cart1.id,
          giftCardCode: cardA.code,
          idempotencyKey: "demo-step-1",
        });
        expect(receipt1.subtotal).toBe(440);
        expect(receipt1.amountPaidByCard).toBe(440);
        expect(receipt1.amountPaidSeparately).toBe(0);
        expect(receipt1.updatedCardBalance).toBe(60);
        expect(receipt1.maskedGiftCardCode).not.toBe(cardA.code);
        expect(receipt1.maskedGiftCardCode).toMatch(/^\*{4}-/);

        // Step 2: 1x ESP (₹100) with Card A -> Paid ₹60 by card, ₹40 separate, A: ₹0
        const cart2 = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart2.id, productsBySku.get("ESP")!.variantId, 1);

        const receipt2 = await executeBrewPointsCheckout(container, {
          cartId: cart2.id,
          giftCardCode: cardA.code,
          idempotencyKey: "demo-step-2",
        });
        expect(receipt2.subtotal).toBe(100);
        expect(receipt2.amountPaidByCard).toBe(60);
        expect(receipt2.amountPaidSeparately).toBe(40);
        expect(receipt2.updatedCardBalance).toBe(0);

        // Step 3: Card A again on 1x ESP -> rejected, balance stays ₹0
        const cart3 = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart3.id, productsBySku.get("ESP")!.variantId, 1);
        await expect(
          previewGiftCardOnCart(container, cart3.id, cardA.code)
        ).rejects.toThrow(/remaining balance/i);
        expect(await getStoreCreditBalance(container, cardA.storeCreditAccountId)).toBe(0);

        // Step 4: Card B on 1x PRM + 1x CKE -> rejected (PRM ineligible), B stays ₹250
        const cart4 = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart4.id, productsBySku.get("PRM")!.variantId, 1);
        await addCartItemWithStockCheck(container, cart4.id, productsBySku.get("CKE")!.variantId, 1);
        await expect(
          executeBrewPointsCheckout(container, {
            cartId: cart4.id,
            giftCardCode: cardB.code,
            idempotencyKey: "demo-step-4",
          })
        ).rejects.toThrow(/Premium Coffee/i);
        expect(await getStoreCreditBalance(container, cardB.storeCreditAccountId)).toBe(250);

        // Step 5: 1x CLD (₹250) with Card B -> Paid ₹250 by card, ₹0 separate, B: ₹0
        const cart5 = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart5.id, productsBySku.get("CLD")!.variantId, 1);
        const receipt5 = await executeBrewPointsCheckout(container, {
          cartId: cart5.id,
          giftCardCode: cardB.code,
          idempotencyKey: "demo-step-5",
        });
        expect(receipt5.subtotal).toBe(250);
        expect(receipt5.amountPaidByCard).toBe(250);
        expect(receipt5.amountPaidSeparately).toBe(0);
        expect(receipt5.updatedCardBalance).toBe(0);

        // Verify final inventory counts: ESP: 9, CAP: 6, CLD: 5, PRM: 4, CKE: 11
        const finalCatalog = await listStorefrontCatalog(container);
        const stockBySku = new Map(finalCatalog.map((p) => [p.sku, p.stockQuantity]));
        expect(stockBySku.get("ESP")).toBe(9);
        expect(stockBySku.get("CAP")).toBe(6);
        expect(stockBySku.get("CLD")).toBe(5);
        expect(stockBySku.get("PRM")).toBe(4);
        expect(stockBySku.get("CKE")).toBe(11);
      });

      it("rejects checkout when gift card expires between preview and confirmation", async () => {
        const container = getContainer();
        const clock = new TestClock(new Date());
        const expiresSoon = new Date(clock.now().getTime() + 2 * 60_000);
        const card = await issueCard(750, expiresSoon, "Promotional — flash expiry test");

        const cart = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart.id, productsBySku.get("ESP")!.variantId, 1);

        // Preview succeeds while card is valid
        const preview = await previewGiftCardOnCart(container, cart.id, card.code, clock);
        expect(preview.amountCoveredByCard).toBe(100);
        expect(preview.projectedCardBalance).toBe(650);

        // Advance time past expiry before checkout confirmation
        clock.advanceMinutes(5);
        await expect(
          executeBrewPointsCheckout(container, {
            cartId: cart.id,
            giftCardCode: card.code,
            idempotencyKey: "expiry-between-preview-and-checkout",
            clock,
          })
        ).rejects.toThrow(/expired/i);

        // Verify zero balance deduction and intact stock
        expect(await getStoreCreditBalance(container, card.storeCreditAccountId)).toBe(750);
        const finalCatalog = await listStorefrontCatalog(container);
        expect(finalCatalog.find((p) => p.sku === "ESP")?.stockQuantity).toBe(10);
      });

      it("prevents duplicate deductions on concurrent checkout requests with the same idempotency key", async () => {
        const container = getContainer();
        const card = await issueCard(500, null, "Standard — idempotency test");

        const cart = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart.id, productsBySku.get("ESP")!.variantId, 1);

        const [r1, r2] = await Promise.all([
          executeBrewPointsCheckout(container, {
            cartId: cart.id,
            giftCardCode: card.code,
            idempotencyKey: "idem-concurrent-1",
          }),
          executeBrewPointsCheckout(container, {
            cartId: cart.id,
            giftCardCode: card.code,
            idempotencyKey: "idem-concurrent-1",
          }),
        ]);

        expect(r1.orderId).toBe(r2.orderId);
        expect(await getStoreCreditBalance(container, card.storeCreditAccountId)).toBe(400);
        const finalCatalog = await listStorefrontCatalog(container);
        expect(finalCatalog.find((p) => p.sku === "ESP")?.stockQuantity).toBe(9);
      });

      it("immediately reflects admin eligibility toggle in cart verification", async () => {
        const container = getContainer();
        const esp = productsBySku.get("ESP")!;
        const card = await issueCard(300, null, "Standard — eligibility toggle test");

        const cart = await createBrewPointsCart(container);
        await addCartItemWithStockCheck(container, cart.id, esp.variantId, 1);

        const beforeToggle = await previewGiftCardOnCart(container, cart.id, card.code);
        expect(beforeToggle.valid).toBe(true);

        await updateProductEligibilityWorkflow(container).run({
          input: { productId: esp.id, acceptsGiftCards: false },
        });

        const refreshedCart = await getEnrichedCart(container, cart.id);
        expect(refreshedCart.giftCardEligible).toBe(false);
        expect(refreshedCart.ineligibleItems[0].sku).toBe("ESP");

        await expect(
          executeBrewPointsCheckout(container, {
            cartId: cart.id,
            giftCardCode: card.code,
            idempotencyKey: "eligibility-revoked-before-checkout",
          })
        ).rejects.toThrow(/Espresso/i);

        expect(await getStoreCreditBalance(container, card.storeCreditAccountId)).toBe(300);
      });
    });
  },
});
