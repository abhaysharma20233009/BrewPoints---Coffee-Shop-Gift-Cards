export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  public now(): Date {
    return new Date();
  }
}

/**
 * Evaluates whether a gift card is expired at the exact moment `now` provided by the Clock.
 * Accepts null/undefined `expiresAt` (Standard cards have no expiry).
 */
export function isGiftCardExpired(
  expiresAt: Date | string | null | undefined,
  clock: Clock = new SystemClock()
): boolean {
  if (!expiresAt) {
    return false;
  }
  const expiryDate = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(expiryDate.getTime())) {
    return true;
  }
  return expiryDate.getTime() <= clock.now().getTime();
}

/**
 * Masks a gift card code so the full secret code is NEVER exposed on receipts or logs.
 * Example: "GIFT-ABCD-EF12" -> "****-EF12"
 */
export function maskGiftCardCode(code: string | null | undefined): string {
  if (!code) {
    return "****";
  }
  const trimmed = code.trim();
  if (trimmed.length <= 4) {
    return "****";
  }
  const lastFour = trimmed.slice(-4).toUpperCase();
  return `****-${lastFour}`;
}

/**
 * Normalizes a user-entered gift card code without exposing or mutating semantics.
 */
export function normalizeGiftCardCode(code: string | null | undefined): string {
  return (code ?? "").trim().toUpperCase();
}
