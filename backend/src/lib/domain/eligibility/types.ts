/**
 * Specification / Strategy Pattern for gift card eligibility evaluation.
 *
 * Adding future rules (e.g., CategoryEligibilityRule, CollectionEligibilityRule,
 * ChannelEligibilityRule, TimeWindowEligibilityRule) requires only implementing
 * `EligibilityRule` and registering it in the evaluator — zero edits to core Medusa,
 * plugins, or existing rules (Open/Closed Principle).
 */

export interface EligibilityCartItem {
  lineItemId: string;
  productId: string;
  variantId: string;
  sku: string | null;
  title: string;
  quantity: number;
  unitPrice: number;
  acceptsGiftCards: boolean;
  /** Optional category IDs populated when category-level rules are enabled. */
  categoryIds?: string[];
}

export interface EligibilityContext {
  items: EligibilityCartItem[];
  evaluatedAt: Date;
}

export interface IneligibleItemDetail {
  lineItemId: string;
  productId: string;
  sku: string | null;
  title: string;
  reason: string;
  ruleName: string;
}

export interface RuleEvaluationResult {
  eligible: boolean;
  ineligibleItems: IneligibleItemDetail[];
}

export interface EligibilityRule {
  readonly name: string;
  evaluate(context: EligibilityContext): RuleEvaluationResult;
}
