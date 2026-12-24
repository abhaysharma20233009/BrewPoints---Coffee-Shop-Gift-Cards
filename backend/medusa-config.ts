import { defineConfig, loadEnv } from "@medusajs/framework/utils";

const fs = require("fs");
const path = require("path");
loadEnv(process.env.NODE_ENV || "development", process.cwd());

module.exports = defineConfig({
  projectConfig: {
     databaseUrl: process.env.DATABASE_URL,

  databaseDriverOptions: {
    connection: {
      ssl: {
        ca: fs.readFileSync(
          path.resolve(__dirname, "certs/ca.pem"),
          "utf8"
        ),
        rejectUnauthorized: true,
      },
    },
    },
    http: {
      storeCors: process.env.STORE_CORS || "http://localhost:8000",
      adminCors: process.env.ADMIN_CORS || "http://localhost:9000,http://localhost:5173",
      authCors: process.env.AUTH_CORS || "http://localhost:8000,http://localhost:9000",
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
