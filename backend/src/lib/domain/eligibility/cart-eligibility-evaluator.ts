import { ProductFlagEligibilityRule } from "./product-flag-rule";
import { EligibilityContext, EligibilityRule, IneligibleItemDetail, RuleEvaluationResult } from "./types";

export interface CartEligibilityReport {
  eligible: boolean;
  ineligibleItems: IneligibleItemDetail[];
  summaryMessage: string | null;
}

/**
 * Composite evaluator enforcing BrewPoints' all-or-nothing cart eligibility rule:
 * If ANY item fails ANY registered rule, the entire cart is ineligible for gift cards.
 */
export class CartEligibilityEvaluator {
  private readonly rules: EligibilityRule[];

  constructor(rules: EligibilityRule[]) {
    this.rules = [...rules];
  }

  public evaluate(context: EligibilityContext): CartEligibilityReport {
    if (context.items.length === 0) {
      return {
        eligible: false,
        ineligibleItems: [],
        summaryMessage: "Your cart is empty. Add at least one item before applying a gift card.",
      };
    }

    const ineligibleByProduct = new Map<string, IneligibleItemDetail>();

    for (const rule of this.rules) {
      const result = rule.evaluate(context);
      for (const item of result.ineligibleItems) {
        if (!ineligibleByProduct.has(item.lineItemId)) {
          ineligibleByProduct.set(item.lineItemId, item);
        }
      }
    }

    const ineligibleItems = Array.from(ineligibleByProduct.values());
    if (ineligibleItems.length === 0) {
      return {
        eligible: true,
        ineligibleItems: [],
        summaryMessage: null,
      };
    }

    const names = ineligibleItems.map((i) => i.title);
    const summaryMessage =
      names.length === 1
        ? `${names[0]} does not accept gift cards. Remove it to use a gift card, or continue paying normally.`
        : `These items do not accept gift cards: ${names.join(", ")}. Remove them to use a gift card, or continue paying normally.`;

    return {
      eligible: false,
      ineligibleItems,
      summaryMessage,
    };
  }
}

export function createDefaultEligibilityEvaluator(): CartEligibilityEvaluator {
  // Future extension point: append CategoryEligibilityRule here without altering existing logic.
  return new CartEligibilityEvaluator([new ProductFlagEligibilityRule()]);
}
