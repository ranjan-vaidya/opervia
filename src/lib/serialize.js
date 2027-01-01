import { ObjectId } from "mongodb";
import { BadRequestError } from "./errors.js";

/**
 * Parses a string or ObjectId into a MongoDB ObjectId.
 * Throws BadRequestError if invalid.
 * @param {string | ObjectId} value
 * @param {string} [label="id"]
 * @returns {ObjectId}
 */
export function toObjectId(value, label = "id") {
  if (value instanceof ObjectId) return value;
  if (typeof value === "string" && ObjectId.isValid(value) && String(new ObjectId(value)) === value) {
    return new ObjectId(value);
  }
  throw new BadRequestError(`Invalid ${label}`);
}

/**
 * Recursively converts MongoDB ObjectId and Date values into JSON-safe strings.
 * @param {unknown} value
 * @returns {unknown}
 */
export function serializeDoc(value) {
  if (value === null || value === undefined) return value;
  if (value instanceof ObjectId) return value.toHexString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serializeDoc);
  if (typeof value === "object") {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (key === "passwordHash") continue;
      out[key] = serializeDoc(val);
    }
    return out;
  }
  return value;
}
