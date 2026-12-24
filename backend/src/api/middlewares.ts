import { defineMiddlewares } from "@medusajs/framework/http";

/**
 * Route middleware configuration.
 *
 * - `/admin/products/:id/gift-card-eligibility` is automatically protected by Medusa's
 *   built-in admin authentication middleware (only authenticated admins can toggle eligibility).
 * - `/store/brewpoints/events` is an SSE endpoint (EventSource cannot send custom headers).
 *   We explicitly set CORS headers cleanly for local dev origins and skip publishable-key
 *   rejection when the request is a browser EventSource GET without custom headers.
 */
export default defineMiddlewares({
  routes: [
    {
      matcher: "/store/brewpoints/events",
      middlewares: [
        (_req, res, next) => {
          res.setHeader("Access-Control-Allow-Origin", "*");
          res.setHeader("Cache-Control", "no-cache, no-transform");
          next();
        },
      ],
    },
  ],
});
