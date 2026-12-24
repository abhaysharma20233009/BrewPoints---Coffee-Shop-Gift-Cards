import { EventEmitter } from "events";
import { BREWPOINTS_CONFIG } from "../../config/constants";

export interface ProductEligibilityChangedEvent {
  type: typeof BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_ELIGIBILITY_CHANGED;
  productId: string;
  sku: string | null;
  title: string;
  acceptsGiftCards: boolean;
  timestamp: string;
}

export interface ProductCatalogChangedEvent {
  type: typeof BREWPOINTS_CONFIG.REALTIME_EVENTS.PRODUCT_CATALOG_CHANGED;
  action: "created" | "updated" | "deleted";
  productId: string;
  timestamp: string;
}

export type BrewPointsRealtimeEvent =
  | ProductEligibilityChangedEvent
  | ProductCatalogChangedEvent;

export type RealtimeListener = (event: BrewPointsRealtimeEvent) => void;

/**
 * Observer / Pub-Sub event bus for pushing sub-second Admin changes to open storefronts via SSE.
 * For multi-instance deployments, swap the internal emitter with Redis Pub/Sub or Postgres LISTEN/NOTIFY
 * behind this same interface.
 */
class RealtimeEventBus {
  private readonly emitter = new EventEmitter();
  private static instance: RealtimeEventBus | null = null;

  private constructor() {
    this.emitter.setMaxListeners(200);
  }

  public static getInstance(): RealtimeEventBus {
    if (!RealtimeEventBus.instance) {
      RealtimeEventBus.instance = new RealtimeEventBus();
    }
    return RealtimeEventBus.instance;
  }

  public publish(event: BrewPointsRealtimeEvent): void {
    this.emitter.emit("event", event);
  }

  public subscribe(listener: RealtimeListener): () => void {
    this.emitter.on("event", listener);
    return () => {
      this.emitter.off("event", listener);
    };
  }
}

export const realtimeEventBus = RealtimeEventBus.getInstance();
