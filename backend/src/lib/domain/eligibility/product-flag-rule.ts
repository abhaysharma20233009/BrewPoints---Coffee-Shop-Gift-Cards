import { EligibilityContext, EligibilityRule, IneligibleItemDetail, RuleEvaluationResult } from "./types";

/**
 * Product-level eligibility specification.
 * Reads the persisted `accepts_gift_cards` flag resolved from the Product Module extension.
 */
export class ProductFlagEligibilityRule implements EligibilityRule {
  public readonly name = "product_flag";

  public evaluate(context: EligibilityContext): RuleEvaluationResult {
    const ineligibleItems: IneligibleItemDetail[] = [];

    for (const item of context.items) {
      if (!item.acceptsGiftCards) {
        ineligibleItems.push({
          lineItemId: item.lineItemId,
          productId: item.productId,
          sku: item.sku,
          title: item.title,
          ruleName: this.name,
          reason: `${item.title} does not accept gift cards.`,
        });
      }
    }

    return {
      eligible: ineligibleItems.length === 0,
      ineligibleItems,
    };
  }
}
