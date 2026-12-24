/**
 * Server-side Policy Pattern for allocating a gift card balance against a cart subtotal.
 * Single source of truth: the storefront MUST render these server-computed numbers directly
 * rather than duplicating balance calculations in the browser.
 */
export interface AllocationInput {
  subtotal: number;
  availableBalance: number;
  currencyCode: string;
}

export interface AllocationResult {
  subtotal: number;
  availableBalance: number;
  amountCoveredByCard: number;
  amountStillDue: number;
  projectedCardBalance: number;
  currencyCode: string;
}

export class GiftCardAllocationPolicy {
  public calculate(input: AllocationInput): AllocationResult {
    const subtotal = Math.max(0, Math.round(Number(input.subtotal) || 0));
    const availableBalance = Math.max(0, Math.round(Number(input.availableBalance) || 0));

    const amountCoveredByCard = Math.min(availableBalance, subtotal);
    const amountStillDue = subtotal - amountCoveredByCard;
    const projectedCardBalance = availableBalance - amountCoveredByCard;

    return {
      subtotal,
      availableBalance,
      amountCoveredByCard,
      amountStillDue,
      projectedCardBalance,
      currencyCode: input.currencyCode.toLowerCase(),
    };
  }
}

export const defaultAllocationPolicy = new GiftCardAllocationPolicy();
