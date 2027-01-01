import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { __setTestMongoClient } from "@/lib/db";
import { ensureIndexes } from "@/lib/indexes";
import { COLLECTIONS } from "@/lib/collections";

/**
 * Starts a single-node in-memory MongoDB replica set (supports multi-document transactions)
 * and wires it into src/lib/db.js for integration tests.
 */
export async function startTestReplicaSet(dbName = "opervia_test") {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  const uri = replSet.getUri();
  const client = new MongoClient(uri, { maxPoolSize: 20 });
  await client.connect();
  const db = client.db(dbName);
  __setTestMongoClient(client, dbName);
  await ensureIndexes(db);

  return {
    replSet,
    client,
    db,
    async stop() {
      __setTestMongoClient(null, null);
      await client.close();
      await replSet.stop();
    },
  };
}

/**
 * Loads a seeded user context matching what requireSession() returns.
 * @param {import("mongodb").Db} db
 * @param {string} email
 */
export async function getTestUserContext(db, email) {
  const user = await db
    .collection(COLLECTIONS.USERS)
    .findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new Error(`Test user not found: ${email}`);
  }
  const company = await db
    .collection(COLLECTIONS.COMPANIES)
    .findOne({ _id: user.companyId });
  return {
    userId: user._id,
    companyId: user.companyId,
    companyName: company?.name || "",
    name: user.name,
    email: user.email,
    role: user.role,
  };
}
