export type BrewPointsErrorCode =
  | "CART_EMPTY"
  | "CART_NOT_FOUND"
  | "PRODUCT_UNAVAILABLE"
  | "INSUFFICIENT_STOCK"
  | "INELIGIBLE_ITEMS"
  | "GIFT_CARD_CODE_REQUIRED"
  | "GIFT_CARD_NOT_FOUND"
  | "GIFT_CARD_EXPIRED"
  | "GIFT_CARD_ZERO_BALANCE"
  | "GIFT_CARD_CURRENCY_MISMATCH"
  | "CHECKOUT_IN_PROGRESS"
  | "DUPLICATE_CHECKOUT"
  | "CHECKOUT_FAILED"
  | "INVALID_INPUT";

export interface BrewPointsErrorDetails {
  [key: string]: unknown;
}

export class BrewPointsError extends Error {
  public readonly code: BrewPointsErrorCode;
  public readonly statusCode: number;
  public readonly details?: BrewPointsErrorDetails;

  constructor(
    code: BrewPointsErrorCode,
    message: string,
    statusCode = 400,
    details?: BrewPointsErrorDetails
  ) {
    super(message);
    this.name = "BrewPointsError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, BrewPointsError.prototype);
  }

  public toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}

export function isBrewPointsError(err: unknown): err is BrewPointsError {
  return err instanceof BrewPointsError;
}
