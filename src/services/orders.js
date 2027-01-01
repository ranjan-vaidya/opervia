import crypto from "crypto";
import { getDb } from "@/lib/db";
import { COLLECTIONS } from "@/lib/collections";
import { assertRole, ROLES, tenantFilter } from "@/lib/authz";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { ORDER_STATUS, ORDER_TRANSITIONS } from "@/lib/order-constants";
import { serializeDoc, toObjectId } from "@/lib/serialize";
import { runInTransaction } from "@/lib/transactions";
import { escapeRegex } from "@/lib/validation";
import {
  deductDispatchedStock,
  releaseOrderStock,
  reserveOrderStock,
} from "./stockEngine.js";

function computeRequestHash({ action, orderId, note }) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify({ action, orderId, note: note || "" }))
    .digest("hex");
}

function generateOrderNumber(companyName) {
  const prefix = (companyName || "OPV")
    .replace(/[^A-Za-z]/g, "")
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, "X");
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-ORD-${ts}-${rand}`;
}

/**
 * Lists paginated, tenant-scoped orders with status/customer/search filters.
 */
export async function listOrders(ctx, query) {
  const db = await getDb();
  const match = tenantFilter(ctx);

  if (query.status) {
    match.status = query.status;
  }
  if (query.customerId) {
    match.customerId = toObjectId(query.customerId, "customerId");
  }
  if (query.search) {
    const rx = escapeRegex(query.search);
    match.$or = [
      { orderNumber: { $regex: rx, $options: "i" } },
      { customerName: { $regex: rx, $options: "i" } },
    ];
  }

  const [total, orders] = await Promise.all([
    db.collection(COLLECTIONS.ORDERS).countDocuments(match),
    db
      .collection(COLLECTIONS.ORDERS)
      .find(match, {
        projection: {
          orderNumber: 1,
          customerId: 1,
          customerName: 1,
          status: 1,
          totalAmount: 1,
          items: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      })
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
  ]);

  return {
    items: orders.map((o) => ({
      ...o,
      itemCount: o.items?.length || 0,
      totalUnits: (o.items || []).reduce((acc, it) => acc + (it.quantity || 0), 0),
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Loads one order with warehouse names, customer info, live stock context,
 * actor names on the timeline, and order-scoped stock movements.
 */
export async function getOrderDetail(ctx, orderIdStr) {
  const db = await getDb();
  const orderId = toObjectId(orderIdStr, "orderId");

  const order = await db
    .collection(COLLECTIONS.ORDERS)
    .findOne(tenantFilter(ctx, { _id: orderId }));
  if (!order) {
    throw new NotFoundError("Order not found");
  }

  const actorIds = [
    ...new Set(
      (order.statusHistory || [])
        .map((h) => h.actorId?.toHexString?.())
        .filter(Boolean)
    ),
  ].map((id) => toObjectId(id));

  const [customer, warehouses, actors, movements, balances] = await Promise.all([
    db
      .collection(COLLECTIONS.CUSTOMERS)
      .findOne(tenantFilter(ctx, { _id: order.customerId })),
    db.collection(COLLECTIONS.WAREHOUSES).find(tenantFilter(ctx)).toArray(),
    actorIds.length > 0
      ? db
          .collection(COLLECTIONS.USERS)
          .find(tenantFilter(ctx, { _id: { $in: actorIds } }), {
            projection: { name: 1, role: 1, email: 1 },
          })
          .toArray()
      : [],
    db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .find(tenantFilter(ctx, { orderId }))
      .sort({ createdAt: -1 })
      .toArray(),
    db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .find(
        tenantFilter(ctx, {
          productId: { $in: order.items.map((it) => it.productId) },
        })
      )
      .toArray(),
  ]);

  const whMap = new Map(warehouses.map((w) => [w._id.toHexString(), w]));
  const actorMap = new Map(actors.map((a) => [a._id.toHexString(), a]));
  const balMap = new Map(
    balances.map((b) => [
      `${b.productId.toHexString()}:${b.warehouseId.toHexString()}`,
      b,
    ])
  );

  const enrichedItems = order.items.map((item) => {
    const wh = whMap.get(item.warehouseId.toHexString());
    const bal = balMap.get(
      `${item.productId.toHexString()}:${item.warehouseId.toHexString()}`
    );
    return {
      ...item,
      warehouseCode: wh?.code || "",
      warehouseName: wh?.name || "",
      currentAvailable: bal?.available ?? 0,
      currentReserved: bal?.reserved ?? 0,
      lineTotal: item.quantity * item.unitPrice,
    };
  });

  const enrichedHistory = (order.statusHistory || []).map((entry) => {
    const actor = entry.actorId
      ? actorMap.get(entry.actorId.toHexString())
      : null;
    return {
      ...entry,
      actorName: actor?.name || actor?.email || "System",
      actorRole: actor?.role || "",
    };
  });

  const enrichedMovements = movements.map((m) => ({
    ...m,
    warehouseCode: whMap.get(m.warehouseId.toHexString())?.code || "",
    warehouseName: whMap.get(m.warehouseId.toHexString())?.name || "",
  }));

  return {
    order: {
      ...order,
      items: enrichedItems,
      statusHistory: enrichedHistory,
    },
    customer,
    movements: enrichedMovements,
  };
}

/**
 * Creates a multi-product order in Draft (or immediately Submitted).
 * Always derives unitPrice, sku, and name from the server database (never from client input).
 * Admin or Sales only.
 */
export async function createOrder(ctx, input) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.SALES]);
  const db = await getDb();
  const now = new Date();

  const customerId = toObjectId(input.customerId, "customerId");
  const productIds = [...new Set(input.items.map((it) => it.productId))].map((id) =>
    toObjectId(id, "productId")
  );
  const warehouseIds = [...new Set(input.items.map((it) => it.warehouseId))].map(
    (id) => toObjectId(id, "warehouseId")
  );

  const [customer, products, warehouses] = await Promise.all([
    db
      .collection(COLLECTIONS.CUSTOMERS)
      .findOne(tenantFilter(ctx, { _id: customerId, isActive: true })),
    db
      .collection(COLLECTIONS.PRODUCTS)
      .find(tenantFilter(ctx, { _id: { $in: productIds }, isActive: true }))
      .toArray(),
    db
      .collection(COLLECTIONS.WAREHOUSES)
      .find(tenantFilter(ctx, { _id: { $in: warehouseIds }, isActive: true }))
      .toArray(),
  ]);

  if (!customer) throw new NotFoundError("Customer not found");
  if (products.length !== productIds.length) {
    throw new NotFoundError("One or more selected products were not found");
  }
  if (warehouses.length !== warehouseIds.length) {
    throw new NotFoundError("One or more selected warehouses were not found");
  }

  const prodMap = new Map(products.map((p) => [p._id.toHexString(), p]));

  const items = input.items.map((it) => {
    const prod = prodMap.get(it.productId);
    return {
      productId: prod._id,
      warehouseId: toObjectId(it.warehouseId, "warehouseId"),
      sku: prod.sku,
      name: prod.name,
      quantity: it.quantity,
      unitPrice: prod.price,
    };
  });

  const totalAmount = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );

  const statusHistory = [
    {
      status: ORDER_STATUS.DRAFT,
      actorId: ctx.userId,
      note: "Order created",
      at: now,
    },
  ];
  let status = ORDER_STATUS.DRAFT;
  if (input.submitImmediately) {
    status = ORDER_STATUS.SUBMITTED;
    statusHistory.push({
      status: ORDER_STATUS.SUBMITTED,
      actorId: ctx.userId,
      note: "Submitted for approval on creation",
      at: new Date(now.getTime() + 1),
    });
  }

  const doc = {
    companyId: ctx.companyId,
    orderNumber: generateOrderNumber(ctx.companyName),
    customerId: customer._id,
    customerName: customer.name,
    status,
    items,
    totalAmount,
    statusHistory,
    notes: input.notes || "",
    createdBy: ctx.userId,
    createdAt: now,
    updatedAt: now,
  };

  const res = await db.collection(COLLECTIONS.ORDERS).insertOne(doc);
  doc._id = res.insertedId;
  return doc;
}

/**
 * Resolves a duplicate idempotency key lookup OUTSIDE the aborted transaction.
 */
async function resolveExistingIdempotencyKey(db, companyId, key, requestHash) {
  const existing = await db
    .collection(COLLECTIONS.IDEMPOTENCY_KEYS)
    .findOne({ companyId, key });
  if (!existing) return null;

  if (existing.requestHash !== requestHash) {
    throw new ConflictError(
      "Idempotency-Key was already used with a different request payload.",
      { code: "IDEMPOTENCY_MISMATCH" }
    );
  }

  return {
    status: existing.responseStatus || 200,
    body: {
      ...existing.responseBody,
      replayed: true,
    },
  };
}

/**
 * Executes a guarded, transactional, idempotent order status transition with
 * exact Section D stock invariants.
 *
 * @param {any} ctx - Server-derived authenticated tenant context
 * @param {string} orderIdStr
 * @param {{ action: string, note?: string }} input
 * @param {{ idempotencyKey?: string }} [options]
 * @returns {Promise<{ status: number, body: { order: any, action: string, replayed: boolean } }>}
 */
export async function transitionOrder(
  ctx,
  orderIdStr,
  input,
  { idempotencyKey = "" } = {}
) {
  const rule = ORDER_TRANSITIONS[input.action];
  if (!rule) {
    throw new ConflictError(`Unknown order action: ${input.action}`);
  }

  // Enforce server-side RBAC before touching the database
  assertRole(ctx, rule.roles);

  const orderId = toObjectId(orderIdStr, "orderId");
  const normalizedKey = idempotencyKey?.trim() || "";
  const requestHash = computeRequestHash({
    action: input.action,
    orderId: orderId.toHexString(),
    note: input.note || "",
  });

  const db = await getDb();

  try {
    return await runInTransaction(async (session) => {
      // 1. Idempotency replay check inside the transaction
      if (normalizedKey) {
        const existing = await db
          .collection(COLLECTIONS.IDEMPOTENCY_KEYS)
          .findOne({ companyId: ctx.companyId, key: normalizedKey }, { session });
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw new ConflictError(
              "Idempotency-Key was already used with a different request payload.",
              { code: "IDEMPOTENCY_MISMATCH" }
            );
          }
          return {
            status: existing.responseStatus || 200,
            body: {
              ...existing.responseBody,
              replayed: true,
            },
          };
        }
      }

      // 2. Verify order exists and belongs to this company (404 otherwise)
      const currentOrder = await db
        .collection(COLLECTIONS.ORDERS)
        .findOne(tenantFilter(ctx, { _id: orderId }), { session });
      if (!currentOrder) {
        throw new NotFoundError("Order not found");
      }

      if (!rule.from.includes(currentOrder.status)) {
        throw new ConflictError(
          `Cannot ${input.action} order ${currentOrder.orderNumber} while status is "${currentOrder.status}". Expected: ${rule.from.join(" or ")}.`,
          { code: "INVALID_STATUS_TRANSITION" }
        );
      }

      const now = new Date();
      const historyEntry = {
        status: rule.to,
        actorId: ctx.userId,
        note: input.note || rule.label,
        at: now,
      };

      // 3. Atomic status transition guard on the order document
      const updatedOrder = await db.collection(COLLECTIONS.ORDERS).findOneAndUpdate(
        tenantFilter(ctx, {
          _id: orderId,
          status: { $in: rule.from },
        }),
        {
          $set: { status: rule.to, updatedAt: now },
          $push: { statusHistory: historyEntry },
        },
        { session, returnDocument: "after" }
      );

      if (!updatedOrder) {
        throw new ConflictError(
          `Order ${currentOrder.orderNumber} was modified concurrently. Please refresh and try again.`,
          { code: "CONCURRENT_STATUS_CONFLICT" }
        );
      }

      // 4. Execute Section D stock engine rule in the SAME transaction
      if (rule.stockEffect === "RESERVE") {
        await reserveOrderStock({
          db,
          session,
          companyId: ctx.companyId,
          order: updatedOrder,
          actor: ctx,
          now,
        });
      } else if (rule.stockEffect === "DEDUCT") {
        await deductDispatchedStock({
          db,
          session,
          companyId: ctx.companyId,
          order: updatedOrder,
          actor: ctx,
          now,
        });
      } else if (rule.stockEffect === "RELEASE") {
        await releaseOrderStock({
          db,
          session,
          companyId: ctx.companyId,
          order: updatedOrder,
          actor: ctx,
          now,
        });
      }

      const responseBody = {
        order: serializeDoc(updatedOrder),
        action: input.action,
        replayed: false,
      };

      // 5. Persist idempotency result inside the SAME transaction
      if (normalizedKey) {
        await db.collection(COLLECTIONS.IDEMPOTENCY_KEYS).insertOne(
          {
            companyId: ctx.companyId,
            key: normalizedKey,
            action: input.action,
            orderId,
            requestHash,
            responseStatus: 200,
            responseBody,
            createdAt: now,
          },
          { session }
        );
      }

      return {
        status: 200,
        body: responseBody,
      };
    });
  } catch (err) {
    // Handle concurrent duplicate Idempotency-Key races (E11000 aborts the losing txn)
    if (normalizedKey && err && typeof err === "object" && err.code === 11000) {
      const replayed = await resolveExistingIdempotencyKey(
        db,
        ctx.companyId,
        normalizedKey,
        requestHash
      );
      if (replayed) return replayed;
    }
    throw err;
  }
}
