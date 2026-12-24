import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { BREWPOINTS_CONFIG } from "../../../../lib/config/constants";
import { realtimeEventBus } from "../../../../lib/domain/events/realtime-event-bus";

/**
 * GET /store/brewpoints/events
 * Server-Sent Events (SSE) stream pushing Admin product & eligibility updates to
 * open storefronts typically in < 200ms (well within the 2-second SLA).
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse
): Promise<void> {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");

  // Flush headers immediately if supported by the underlying Node/Express response
  if (typeof res.flushHeaders === "function") {
    res.flushHeaders();
  }

  const sendEvent = (payload: unknown) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent({
    type: BREWPOINTS_CONFIG.REALTIME_EVENTS.CONNECTED,
    timestamp: new Date().toISOString(),
  });

  const unsubscribe = realtimeEventBus.subscribe((event) => {
    sendEvent(event);
  });

  const heartbeat = setInterval(() => {
    sendEvent({
      type: BREWPOINTS_CONFIG.REALTIME_EVENTS.HEARTBEAT,
      timestamp: new Date().toISOString(),
    });
  }, BREWPOINTS_CONFIG.SSE_HEARTBEAT_INTERVAL_MS);

  req.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
}
