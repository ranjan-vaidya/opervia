import { MongoClient } from "mongodb";
import { getMongoDbName, getMongoUri } from "./env.js";

const globalForMongo = globalThis;

/**
 * Returns a cached MongoClient connected to the configured replica set.
 * Safe for Next.js HMR and Vercel serverless warm invocations.
 * @returns {Promise<MongoClient>}
 */
export async function getClient() {
  if (globalForMongo._operviaMongoOverrideClient) {
    return globalForMongo._operviaMongoOverrideClient;
  }

  const uri = getMongoUri();

  if (
    !globalForMongo._operviaMongoClientPromise ||
    globalForMongo._operviaMongoUri !== uri
  ) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 8000,
    });
    globalForMongo._operviaMongoUri = uri;
    globalForMongo._operviaMongoClientPromise = client.connect().catch((err) => {
      globalForMongo._operviaMongoClientPromise = undefined;
      throw err;
    });
  }

  return globalForMongo._operviaMongoClientPromise;
}

/**
 * Returns the Opervia MongoDB database instance.
 * @param {string} [dbNameOverride]
 * @returns {Promise<import("mongodb").Db>}
 */
export async function getDb(dbNameOverride) {
  const client = await getClient();
  const dbName =
    dbNameOverride ||
    globalForMongo._operviaMongoOverrideDbName ||
    getMongoDbName();
  return client.db(dbName);
}

/**
 * Returns a typed handle for a collection inside the active database.
 * @param {string} name
 * @returns {Promise<import("mongodb").Collection>}
 */
export async function getCollection(name) {
  const db = await getDb();
  return db.collection(name);
}

/**
 * Overrides the cached client/db for automated tests (e.g., MongoMemoryReplSet).
 * @param {MongoClient | null} client
 * @param {string | null} [dbName=null]
 */
export function __setTestMongoClient(client, dbName = null) {
  globalForMongo._operviaMongoOverrideClient = client || undefined;
  globalForMongo._operviaMongoOverrideDbName = dbName || undefined;
}
