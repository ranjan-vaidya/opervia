import { COLLECTIONS } from "@/lib/collections";
import { ConflictError } from "@/lib/errors";

/**
 * Sorts order line items deterministically by (productId, warehouseId) so concurrent
 * multi-item transactions acquire document locks in the same canonical order,
 * avoiding deadlocks and reducing write-conflict contention.
 *
 * @param {Array<{ productId: import("mongodb").ObjectId, warehouseId: import("mongodb").ObjectId, quantity: number, sku?: string, name?: string }>} items
 */
export function sortItemsCanonically(items) {
  return [...items].sort((a, b) => {
    const prodCmp = a.productId.toHexString().localeCompare(b.productId.toHexString());
    if (prodCmp !== 0) return prodCmp;
    return a.warehouseId.toHexString().localeCompare(b.warehouseId.toHexString());
  });
}

/**
 * Loads warehouse code lookup for clear shortage/conflict error messages.
 * @param {import("mongodb").Db} db
 * @param {import("mongodb").ObjectId} companyId
 * @param {import("mongodb").ClientSession} session
 */
async function loadWarehouseCodes(db, companyId, session) {
  const warehouses = await db
    .collection(COLLECTIONS.WAREHOUSES)
    .find({ companyId }, { projection: { _id: 1, code: 1, name: 1 }, session })
    .toArray();
  return new Map(warehouses.map((w) => [w._id.toHexString(), w]));
}

/**
 * Atomically reserves stock for an order inside an active MongoDB transaction.
 * Condition: available >= quantity  =>  available -= quantity, reserved += quantity
 * Throws ConflictError (aborting the entire transaction) on ANY shortage.
 */
export async function reserveOrderStock({
  db,
  session,
  companyId,
  order,
  actor,
  now,
}) {
  const stockBalances = db.collection(COLLECTIONS.STOCK_BALANCES);
  const stockMovements = db.collection(COLLECTIONS.STOCK_MOVEMENTS);
  const orderedItems = sortItemsCanonically(order.items);
  const whMap = await loadWarehouseCodes(db, companyId, session);

  const movements = [];

  for (const item of orderedItems) {
    const updated = await stockBalances.findOneAndUpdate(
      {
        companyId,
        productId: item.productId,
        warehouseId: item.warehouseId,
        available: { $gte: item.quantity },
      },
      {
        $inc: {
          available: -item.quantity,
          reserved: item.quantity,
        },
        $set: { updatedAt: now },
      },
      { session, returnDocument: "after" }
    );

    if (!updated) {
      const current = await stockBalances.findOne(
        {
          companyId,
          productId: item.productId,
          warehouseId: item.warehouseId,
        },
        { session }
      );
      const wh = whMap.get(item.warehouseId.toHexString());
      const availableQty = current?.available ?? 0;
      throw new ConflictError(
        `Insufficient stock for ${item.sku || item.name} at ${wh?.code || "warehouse"}: requested ${item.quantity}, available ${availableQty}.`,
        {
          code: "INSUFFICIENT_STOCK",
          shortage: {
            productId: item.productId,
            sku: item.sku,
            name: item.name,
            warehouseId: item.warehouseId,
            warehouseCode: wh?.code || "",
            requested: item.quantity,
            available: availableQty,
          },
        }
      );
    }

    movements.push({
      companyId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      orderId: order._id,
      actorId: actor.userId,
      actorName: actor.name || actor.email,
      action: "ORDER_RESERVE",
      reason: `Reserved for order ${order.orderNumber}`,
      availableDelta: -item.quantity,
      reservedDelta: item.quantity,
      balanceAfterAvailable: updated.available,
      balanceAfterReserved: updated.reserved,
      createdAt: now,
    });
  }

  if (movements.length > 0) {
    await stockMovements.insertMany(movements, { session });
  }
}

/**
 * Atomically deducts reserved stock upon order dispatch inside a transaction.
 * Condition: reserved >= quantity  =>  reserved -= quantity (physical stock drops by quantity)
 */
export async function deductDispatchedStock({
  db,
  session,
  companyId,
  order,
  actor,
  now,
}) {
  const stockBalances = db.collection(COLLECTIONS.STOCK_BALANCES);
  const stockMovements = db.collection(COLLECTIONS.STOCK_MOVEMENTS);
  const orderedItems = sortItemsCanonically(order.items);
  const whMap = await loadWarehouseCodes(db, companyId, session);

  const movements = [];

  for (const item of orderedItems) {
    const updated = await stockBalances.findOneAndUpdate(
      {
        companyId,
        productId: item.productId,
        warehouseId: item.warehouseId,
        reserved: { $gte: item.quantity },
      },
      {
        $inc: { reserved: -item.quantity },
        $set: { updatedAt: now },
      },
      { session, returnDocument: "after" }
    );

    if (!updated) {
      const wh = whMap.get(item.warehouseId.toHexString());
      throw new ConflictError(
        `Insufficient reserved stock to dispatch ${item.sku || item.name} at ${wh?.code || "warehouse"}.`,
        { code: "RESERVED_STOCK_MISMATCH" }
      );
    }

    movements.push({
      companyId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      orderId: order._id,
      actorId: actor.userId,
      actorName: actor.name || actor.email,
      action: "ORDER_DISPATCH",
      reason: `Dispatched for order ${order.orderNumber}`,
      availableDelta: 0,
      reservedDelta: -item.quantity,
      balanceAfterAvailable: updated.available,
      balanceAfterReserved: updated.reserved,
      createdAt: now,
    });
  }

  if (movements.length > 0) {
    await stockMovements.insertMany(movements, { session });
  }
}

/**
 * Atomically releases reserved stock back to available when cancelling an
 * Approved or Packed order inside a transaction.
 * Condition: reserved >= quantity  =>  available += quantity, reserved -= quantity
 */
export async function releaseOrderStock({
  db,
  session,
  companyId,
  order,
  actor,
  now,
}) {
  const stockBalances = db.collection(COLLECTIONS.STOCK_BALANCES);
  const stockMovements = db.collection(COLLECTIONS.STOCK_MOVEMENTS);
  const orderedItems = sortItemsCanonically(order.items);
  const whMap = await loadWarehouseCodes(db, companyId, session);

  const movements = [];

  for (const item of orderedItems) {
    const updated = await stockBalances.findOneAndUpdate(
      {
        companyId,
        productId: item.productId,
        warehouseId: item.warehouseId,
        reserved: { $gte: item.quantity },
      },
      {
        $inc: {
          available: item.quantity,
          reserved: -item.quantity,
        },
        $set: { updatedAt: now },
      },
      { session, returnDocument: "after" }
    );

    if (!updated) {
      const wh = whMap.get(item.warehouseId.toHexString());
      throw new ConflictError(
        `Reserved stock mismatch while cancelling ${item.sku || item.name} at ${wh?.code || "warehouse"}.`,
        { code: "RESERVED_STOCK_MISMATCH" }
      );
    }

    movements.push({
      companyId,
      productId: item.productId,
      warehouseId: item.warehouseId,
      orderId: order._id,
      actorId: actor.userId,
      actorName: actor.name || actor.email,
      action: "ORDER_RELEASE",
      reason: `Released on cancel of order ${order.orderNumber}`,
      availableDelta: item.quantity,
      reservedDelta: -item.quantity,
      balanceAfterAvailable: updated.available,
      balanceAfterReserved: updated.reserved,
      createdAt: now,
    });
  }

  if (movements.length > 0) {
    await stockMovements.insertMany(movements, { session });
  }
}
