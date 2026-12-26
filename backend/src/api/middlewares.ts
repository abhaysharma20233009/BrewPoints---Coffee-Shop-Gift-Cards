
import { defineMiddlewares } from "@medusajs/framework/http";
import express from "express";
import fs from "fs";
import path from "path";

/**
 * Resolve the same backend/static directory in development
 * and production (.medusa/server).
 */
const staticCandidates = [
  path.resolve(process.cwd(), "static"),
  path.resolve(process.cwd(), "..", "..", "static"),
];

const staticDir = staticCandidates.find((dir) => fs.existsSync(dir));

if (!staticDir) {
  throw new Error(
    `Backend static directory not found. Checked: ${staticCandidates.join(", ")}`
  );
}

console.log("Serving uploaded images from:", staticDir);

export default defineMiddlewares({
  routes: [
    {
      matcher: "/static",
      middlewares: [express.static(staticDir)],
    },
    {
      matcher: "/static/*",
      middlewares: [express.static(staticDir)],
    },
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
