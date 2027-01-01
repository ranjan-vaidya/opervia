import { getDb } from "@/lib/db";
import { COLLECTIONS } from "@/lib/collections";
import { assertRole, ROLES, tenantFilter } from "@/lib/authz";
import { NotFoundError } from "@/lib/errors";
import { toObjectId } from "@/lib/serialize";
import { escapeRegex } from "@/lib/validation";

/**
 * Lists retail store customers for the caller's company.
 * @param {any} ctx
 * @param {{ search?: string, limit?: number }} [options]
 */
export async function listCustomers(ctx, { search = "", limit = 100 } = {}) {
  const db = await getDb();
  const filter = tenantFilter(ctx, { isActive: true });
  if (search) {
    const rx = escapeRegex(search);
    filter.$or = [
      { name: { $regex: rx, $options: "i" } },
      { city: { $regex: rx, $options: "i" } },
      { email: { $regex: rx, $options: "i" } },
    ];
  }
  return db
    .collection(COLLECTIONS.CUSTOMERS)
    .find(filter)
    .sort({ name: 1 })
    .limit(Math.min(limit, 200))
    .toArray();
}

/**
 * Creates a retail store customer (Admin or Sales only).
 * @param {any} ctx
 * @param {any} input
 */
export async function createCustomer(ctx, input) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.SALES]);
  const db = await getDb();
  const now = new Date();
  const doc = {
    companyId: ctx.companyId,
    name: input.name,
    contactName: input.contactName,
    email: input.email,
    phone: input.phone,
    city: input.city,
    address: input.address,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  const res = await db.collection(COLLECTIONS.CUSTOMERS).insertOne(doc);
  doc._id = res.insertedId;
  return doc;
}

/**
 * Fetches one customer strictly scoped to the caller's company.
 * @param {any} ctx
 * @param {string} customerIdStr
 */
export async function getCustomerById(ctx, customerIdStr) {
  const db = await getDb();
  const customerId = toObjectId(customerIdStr, "customerId");
  const customer = await db
    .collection(COLLECTIONS.CUSTOMERS)
    .findOne(tenantFilter(ctx, { _id: customerId }));
  if (!customer) {
    throw new NotFoundError("Customer not found");
  }
  return customer;
}
