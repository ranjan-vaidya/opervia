import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { MongoClient } from "mongodb";
import { seedDatabase } from "../src/lib/seed-data.js";

async function main() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || "opervia";
  if (!uri) {
    throw new Error("MONGODB_URI is required in .env.local or environment");
  }

  const startedAt = Date.now();
  const client = new MongoClient(uri, { maxPoolSize: 10 });
  try {
    await client.connect();
    const db = client.db(dbName);
    const summary = await seedDatabase(db);
    console.log(`Seed complete in ${((Date.now() - startedAt) / 1000).toFixed(2)}s:`);
    console.table(summary);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
