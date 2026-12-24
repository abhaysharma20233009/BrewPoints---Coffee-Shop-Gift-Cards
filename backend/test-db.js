require("dotenv").config();
const dbUrl = new URL(process.env.DATABASE_URL);
console.log(dbUrl);
console.log("DB Host:", dbUrl.hostname);
console.log("DB Port:", dbUrl.port);
console.log("DB Name:", dbUrl.pathname);
console.log("SSL Mode:", dbUrl.searchParams.get("sslmode"));
const knex = require("knex");

const fs = require("fs");
const path = require("path");

const db = knex({
  client: "pg",
  connection: {
    connectionString: process.env.DATABASE_URL,
    ssl: {
      ca: fs.readFileSync(
        path.join(__dirname, "certs", "ca.pem")
      ).toString(),
      rejectUnauthorized: true
    }
  },
  pool: {
    min: 0,
    max: 2
  }
});

async function testConnection() {
  try {
    const result = await db.raw("SELECT NOW()");
    console.log("Database connected successfully!");
    console.log(result.rows);
  } catch (error) {
    console.error("Database connection failed:", error);
  } finally {
    await db.destroy();
  }
}

testConnection();