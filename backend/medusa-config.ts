
import { defineConfig, loadEnv } from "@medusajs/framework/utils";
import fs from "fs";
import path from "path";

const backendRoot = process.cwd();

loadEnv(process.env.NODE_ENV || "development", backendRoot);

const caCandidates = [
  path.resolve(process.cwd(), "certs", "ca.pem"),
  path.resolve(process.cwd(), "..", "..", "certs", "ca.pem"),
];

const caPath = caCandidates.find((candidate: string) =>
  fs.existsSync(candidate)
);

if (!caPath) {
  throw new Error("Aiven CA certificate not found");
}

if (!fs.existsSync(caPath)) {
  throw new Error(`PostgreSQL CA certificate not found: ${caPath}`);
}

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl: process.env.LOCKING_REDIS_URL,
      cookieOptions: {
      sameSite: "lax",
      secure: false,
    },

    databaseDriverOptions: {
      connection: {
        ssl: {
          ca: fs.readFileSync(caPath, "utf8"),
          rejectUnauthorized: true,
        },
      },
    },
    http: {
      storeCors: process.env.STORE_CORS || "http://localhost:8000",
      adminCors:
        process.env.ADMIN_CORS ||
        "http://localhost:9000,http://localhost:5173",
      authCors:
        process.env.AUTH_CORS ||
        "http://localhost:8000,http://localhost:9000",
      jwtSecret: process.env.JWT_SECRET || "supersecret",
      cookieSecret: process.env.COOKIE_SECRET || "supersecret",
    },
  },
  admin: {
    disable: false,
  },
  plugins: [
    {
      resolve: "@medusajs/loyalty-plugin",
      options: {},
    },
  ],
  modules: [
    {
      resolve: "./src/modules/gift-card-eligibility",
    },
  ],
});
