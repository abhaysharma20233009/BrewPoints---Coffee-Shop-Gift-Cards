import { GiftCardAllocationPolicy } from "../../src/lib/domain/checkout/allocation-policy";
import {
  CheckoutReceipt,
  IdempotencyGuard,
} from "../../src/lib/domain/checkout/checkout-guard";
import {
  Clock,
  isGiftCardExpired,
  maskGiftCardCode,
  normalizeGiftCardCode,
} from "../../src/lib/domain/checkout/gift-card-utils";
import {
  CartEligibilityEvaluator,
  createDefaultEligibilityEvaluator,
  EligibilityCartItem,
  EligibilityRule,
} from "../../src/lib/domain/eligibility";

function makeItem(overrides: Partial<EligibilityCartItem> = {}): EligibilityCartItem {
  return {
    lineItemId: "li_1",
    productId: "prod_esp",
    variantId: "var_esp",
    sku: "ESP",
    title: "Espresso",
    quantity: 1,
    unitPrice: 100,
    acceptsGiftCards: true,
    ...overrides,
  };
}

class FixedClock implements Clock {
  constructor(private current: Date) {}
  public now(): Date {
    return new Date(this.current.getTime());
  }
  public advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}

describe("GiftCardAllocationPolicy — Demo Execution Totals", () => {
  const policy = new GiftCardAllocationPolicy();

  it("handles Step 1: 2x CAP + 1x CKE (₹440) with Card A (₹500)", () => {
    const result = policy.calculate({
      subtotal: 440,
      availableBalance: 500,
      currencyCode: "inr",
    });

    expect(result).toEqual({
      subtotal: 440,
      availableBalance: 500,
      amountCoveredByCard: 440,
      amountStillDue: 0,
      projectedCardBalance: 60,
      currencyCode: "inr",
    });
  });

  it("handles Step 2 partial payment: 1x ESP (₹100) with remaining Card A (₹60)", () => {
    const result = policy.calculate({
      subtotal: 100,
      availableBalance: 60,
      currencyCode: "inr",
    });

    expect(result).toEqual({
      subtotal: 100,
      availableBalance: 60,
      amountCoveredByCard: 60,
      amountStillDue: 40,
      projectedCardBalance: 0,
      currencyCode: "inr",
    });
  });

  it("handles Step 3 depleted Card A (₹0)", () => {
    const result = policy.calculate({
      subtotal: 100,
      availableBalance: 0,
      currencyCode: "inr",
    });

    expect(result.amountCoveredByCard).toBe(0);
    expect(result.amountStillDue).toBe(100);
    expect(result.projectedCardBalance).toBe(0);
  });

  it("handles Step 5 exact match: 1x CLD (₹250) with Card B (₹250)", () => {
    const result = policy.calculate({
      subtotal: 250,
      availableBalance: 250,
      currencyCode: "inr",
    });

    expect(result.amountCoveredByCard).toBe(250);
    expect(result.amountStillDue).toBe(0);
    expect(result.projectedCardBalance).toBe(0);
  });
});

describe("CartEligibilityEvaluator — All-or-Nothing & Extensibility", () => {
  const evaluator = createDefaultEligibilityEvaluator();

  it("allows cart when all products accept gift cards", () => {
    const report = evaluator.evaluate({
      items: [
        makeItem({ lineItemId: "li_cap", sku: "CAP", title: "Cappuccino", quantity: 2, unitPrice: 180 }),
        makeItem({ lineItemId: "li_cke", sku: "CKE", title: "Chocolate Cookie", quantity: 1, unitPrice: 80 }),
      ],
      evaluatedAt: new Date(),
    });

    expect(report.eligible).toBe(true);
    expect(report.ineligibleItems).toHaveLength(0);
    expect(report.summaryMessage).toBeNull();
  });

  it("rejects entire cart and identifies PRM when mixed with eligible item", () => {
    const report = evaluator.evaluate({
      items: [
        makeItem({
          lineItemId: "li_prm",
          productId: "prod_prm",
          sku: "PRM",
          title: "Premium Coffee",
          unitPrice: 350,
          acceptsGiftCards: false,
        }),
        makeItem({
          lineItemId: "li_cke",
          productId: "prod_cke",
          sku: "CKE",
          title: "Chocolate Cookie",
          unitPrice: 80,
          acceptsGiftCards: true,
        }),
      ],
      evaluatedAt: new Date(),
    });

    expect(report.eligible).toBe(false);
    expect(report.ineligibleItems).toHaveLength(1);
    expect(report.ineligibleItems[0].sku).toBe("PRM");
    expect(report.ineligibleItems[0].title).toBe("Premium Coffee");
    expect(report.summaryMessage).toContain("Premium Coffee");
  });

  it("rejects empty cart with descriptive message", () => {
    const report = evaluator.evaluate({ items: [], evaluatedAt: new Date() });
    expect(report.eligible).toBe(false);
    expect(report.summaryMessage).toMatch(/empty/i);
  });

  it("supports plugging in a custom CategoryEligibilityRule without altering existing rules", () => {
    const blockedCategoryRule: EligibilityRule = {
      name: "category_blocklist",
      evaluate(context) {
        const ineligibleItems = context.items
          .filter((item) => item.categoryIds?.includes("cat_reserve"))
          .map((item) => ({
            lineItemId: item.lineItemId,
            productId: item.productId,
            sku: item.sku,
            title: item.title,
            ruleName: "category_blocklist",
            reason: `${item.title} belongs to an ineligible category.`,
          }));
        return { eligible: ineligibleItems.length === 0, ineligibleItems };
      },
    };

    const extendedEvaluator = new CartEligibilityEvaluator([blockedCategoryRule]);
    const report = extendedEvaluator.evaluate({
      items: [makeItem({ acceptsGiftCards: true, categoryIds: ["cat_reserve"] })],
      evaluatedAt: new Date(),
    });

    expect(report.eligible).toBe(false);
    expect(report.ineligibleItems[0].ruleName).toBe("category_blocklist");
  });
});

describe("Gift Card Expiry Between Preview & Checkout + Code Masking", () => {
  it("treats Standard cards (null expiry) as never expired", () => {
    const clock = new FixedClock(new Date("2026-12-24T10:00:00Z"));
    expect(isGiftCardExpired(null, clock)).toBe(false);
    expect(isGiftCardExpired(undefined, clock)).toBe(false);
  });

  it("detects expiry advancing between preview and checkout via injectable Clock", () => {
    const clock = new FixedClock(new Date("2026-12-24T10:00:00Z"));
    const expiresAt = new Date("2026-12-24T10:05:00Z");

    // Preview succeeds at 10:00
    expect(isGiftCardExpired(expiresAt, clock)).toBe(false);

    // 6 minutes pass before checkout confirmation at 10:06
    clock.advanceMinutes(6);
    expect(isGiftCardExpired(expiresAt, clock)).toBe(true);
  });

  it("masks gift card codes so full secret never appears on receipts", () => {
    expect(maskGiftCardCode("GIFT-ABCD-1234")).toBe("****-1234");
    expect(maskGiftCardCode("ABC")).toBe("****");
    expect(maskGiftCardCode(null)).toBe("****");
    expect(normalizeGiftCardCode("  gift-abcd-1234 ")).toBe("GIFT-ABCD-1234");
  });
});

describe("IdempotencyGuard — Duplicate Checkout & Race Condition Prevention", () => {
  it("executes checkout exactly once across concurrent duplicate requests", async () => {
    const guard = new IdempotencyGuard();
    let executionCount = 0;

    const work = async (): Promise<CheckoutReceipt> => {
      executionCount += 1;
      await new Promise((r) => setTimeout(r, 40));
      return {
        orderId: "order_001",
        orderDisplayId: 101,
        subtotal: 440,
        amountPaidByCard: 440,
        amountPaidSeparately: 0,
        updatedCardBalance: 60,
        maskedGiftCardCode: "****-1234",
        currencyCode: "inr",
        completedAt: new Date().toISOString(),
      };
    };

    const [first, second, third] = await Promise.all([
      guard.executeOnce("idem-key-1", ["cart:1", "card:A"], work),
      guard.executeOnce("idem-key-1", ["cart:1", "card:A"], work),
      guard.executeOnce("idem-key-1", ["cart:1", "card:A"], work),
    ]);

    expect(executionCount).toBe(1);
    expect(first.orderId).toBe("order_001");
    expect(first.replayed).toBeUndefined();
    expect(second.replayed).toBe(true);
    expect(third.replayed).toBe(true);
    expect(second.orderId).toBe("order_001");
  });

  it("allows retry after a failed checkout without consuming the idempotency key", async () => {
    const guard = new IdempotencyGuard();
    let attempts = 0;

    await expect(
      guard.executeOnce("idem-key-retry", ["cart:2"], async () => {
        attempts += 1;
        throw new Error("Transient stock check failure");
      })
    ).rejects.toThrow("Transient stock check failure");

    const receipt = await guard.executeOnce("idem-key-retry", ["cart:2"], async () => {
      attempts += 1;
      return {
        orderId: "order_002",
        orderDisplayId: 102,
        subtotal: 100,
        amountPaidByCard: 60,
        amountPaidSeparately: 40,
        updatedCardBalance: 0,
        maskedGiftCardCode: "****-1234",
        currencyCode: "inr",
        completedAt: new Date().toISOString(),
      };
    });

    expect(attempts).toBe(2);
    expect(receipt.orderId).toBe("order_002");
  });
});
