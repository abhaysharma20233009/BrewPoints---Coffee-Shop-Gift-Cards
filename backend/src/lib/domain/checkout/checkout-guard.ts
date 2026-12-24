import { BrewPointsError } from "../errors";

export interface CheckoutReceipt {
  orderId: string;
  orderDisplayId: number | string;
  subtotal: number;
  amountPaidByCard: number;
  amountPaidSeparately: number;
  updatedCardBalance: number | null;
  maskedGiftCardCode: string | null;
  currencyCode: string;
  completedAt: string;
  replayed?: boolean;
}

/**
 * Keyed async lock (Mutex pattern) for serializing concurrent operations on the same resource
 * (e.g., same cart ID or same gift card code) inside a Node.js process.
 *
 * Paired with Medusa's Locking Module (`Modules.LOCKING`) at the service boundary for
 * distributed multi-instance safety.
 */
export class KeyedAsyncLock {
  private readonly queues = new Map<string, Promise<void>>();

  public async acquire<T>(keys: string[], fn: () => Promise<T>): Promise<T> {
    const uniqueSorted = [...new Set(keys)].sort();
    return this.acquireSequential(uniqueSorted, 0, fn);
  }

  private async acquireSequential<T>(
    keys: string[],
    index: number,
    fn: () => Promise<T>
  ): Promise<T> {
    if (index >= keys.length) {
      return fn();
    }
    const key = keys[index];
    const previous = this.queues.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const tail = previous.then(() => current);
    this.queues.set(key, tail);

    await previous;
    try {
      return await this.acquireSequential(keys, index + 1, fn);
    } finally {
      release();
      if (this.queues.get(key) === tail) {
        this.queues.delete(key);
      }
    }
  }
}

export interface IdempotencyRecord {
  status: "in_progress" | "completed";
  receipt?: CheckoutReceipt;
  createdAt: number;
}

/**
 * Lightweight idempotency coordinator.
 * Ensures duplicate checkout requests carrying the same `idempotencyKey` NEVER deduct
 * stock or gift card value more than once, and instead return the original receipt.
 *
 * At the persistence layer, the checkout orchestrator also stores the idempotency key on
 * `order.metadata.brewpoints_idempotency_key` so deduplication survives server restarts.
 */
export class IdempotencyGuard {
  private readonly entries = new Map<string, IdempotencyRecord>();
  private readonly lock = new KeyedAsyncLock();

  public async executeOnce(
    idempotencyKey: string,
    lockKeys: string[],
    work: () => Promise<CheckoutReceipt>
  ): Promise<CheckoutReceipt> {
    const existing = this.entries.get(idempotencyKey);
    if (existing?.status === "completed" && existing.receipt) {
      return { ...existing.receipt, replayed: true };
    }

    const allKeys = [...lockKeys, `idem:${idempotencyKey}`];

    return this.lock.acquire(allKeys, async () => {
      const rechecked = this.entries.get(idempotencyKey);
      if (rechecked?.status === "completed" && rechecked.receipt) {
        return { ...rechecked.receipt, replayed: true };
      }
      if (rechecked?.status === "in_progress") {
        throw new BrewPointsError(
          "CHECKOUT_IN_PROGRESS",
          "A checkout request with this key is already being processed. Please wait.",
          409
        );
      }

      this.entries.set(idempotencyKey, {
        status: "in_progress",
        createdAt: Date.now(),
      });

      try {
        const receipt = await work();
        this.entries.set(idempotencyKey, {
          status: "completed",
          receipt,
          createdAt: Date.now(),
        });
        return receipt;
      } catch (err) {
        // Clear failed attempt so user can retry safely after fixing the issue.
        this.entries.delete(idempotencyKey);
        throw err;
      }
    });
  }

  public get(idempotencyKey: string): IdempotencyRecord | undefined {
    return this.entries.get(idempotencyKey);
  }

  public clear(): void {
    this.entries.clear();
  }
}

export const sharedCheckoutLock = new KeyedAsyncLock();
export const sharedIdempotencyGuard = new IdempotencyGuard();
