import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();

import { MongoClient } from "mongodb";
import { ensureIndexes } from "../src/lib/indexes.js";

async function main() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB_NAME || "opervia";
  if (!uri) {
    throw new Error("MONGODB_URI is required in .env.local or environment");
  }

  const client = new MongoClient(uri, { maxPoolSize: 5 });
  try {
    await client.connect();
    const db = client.db(dbName);
    await ensureIndexes(db);
    console.log(`Indexes ensured successfully on database "${dbName}".`);
  } finally {
    await client.close();
  }
}

main().catch((err) => {
  console.error("Failed to initialize indexes:", err);
  process.exit(1);
});
