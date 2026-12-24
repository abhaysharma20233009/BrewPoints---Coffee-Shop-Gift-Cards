import type { MedusaResponse } from "@medusajs/framework/http";
import { isBrewPointsError } from "../domain/errors";

export function sendBrewPointsError(res: MedusaResponse, err: unknown): void {
  if (isBrewPointsError(err)) {
    res.status(err.statusCode).json(err.toJSON());
    return;
  }

  const message =
    err instanceof Error ? err.message : "An unexpected server error occurred.";
  res.status(500).json({
    error: {
      code: "CHECKOUT_FAILED",
      message,
    },
  });
}
