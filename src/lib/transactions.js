import { getClient } from "./db.js";

const MAX_TXN_RETRIES = 3;

/**
 * Checks whether a MongoDB error is transient and safe to retry inside a transaction.
 * @param {any} err
 * @returns {boolean}
 */
export function isTransientTransactionError(err) {
  if (!err) return false;
  if (typeof err.hasErrorLabel === "function") {
    if (
      err.hasErrorLabel("TransientTransactionError") ||
      err.hasErrorLabel("UnknownTransactionCommitResult")
    ) {
      return true;
    }
  }
  const labels = Array.isArray(err.errorLabels) ? err.errorLabels : [];
  if (
    labels.includes("TransientTransactionError") ||
    labels.includes("UnknownTransactionCommitResult")
  ) {
    return true;
  }
  // WriteConflict = 112
  return err.code === 112 || err.codeName === "WriteConflict";
}

/**
 * Executes a callback inside a MongoDB transaction with bounded retries on
 * transient conflicts only (TransientTransactionError / WriteConflict).
 *
 * @template T
 * @param {(session: import("mongodb").ClientSession) => Promise<T>} fn
 * @param {object} [options]
 * @param {number} [options.maxRetries=3]
 * @returns {Promise<T>}
 */
export async function runInTransaction(fn, { maxRetries = MAX_TXN_RETRIES } = {}) {
  const client = await getClient();
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const session = client.startSession();
    try {
      let result;
      await session.withTransaction(
        async () => {
          result = await fn(session);
        },
        {
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
          readPreference: "primary",
        }
      );
      return result;
    } catch (err) {
      lastError = err;
      if (isTransientTransactionError(err) && attempt < maxRetries) {
        // Short jittered backoff to reduce write-conflict contention
        await new Promise((r) => setTimeout(r, 25 * attempt + Math.random() * 40));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  throw lastError;
}
