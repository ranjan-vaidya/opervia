import { getDb } from "@/lib/db";
import { COLLECTIONS } from "@/lib/collections";
import { assertRole, ROLES, tenantFilter } from "@/lib/authz";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { toObjectId } from "@/lib/serialize";
import { runInTransaction } from "@/lib/transactions";
import { escapeRegex } from "@/lib/validation";

/**
 * Lists all active warehouses for the caller's company.
 * @param {any} ctx
 */
export async function listWarehouses(ctx) {
  const db = await getDb();
  return db
    .collection(COLLECTIONS.WAREHOUSES)
    .find(tenantFilter(ctx, { isActive: true }))
    .sort({ code: 1 })
    .toArray();
}

/**
 * Creates a warehouse for the caller's company (Admin only) and initializes
 * zero-balance rows for all existing products in that company atomically.
 * @param {any} ctx
 * @param {{ code: string, name: string, city: string }} input
 */
export async function createWarehouse(ctx, input) {
  assertRole(ctx, [ROLES.ADMIN]);
  const db = await getDb();
  const now = new Date();

  return runInTransaction(async (session) => {
    const existing = await db
      .collection(COLLECTIONS.WAREHOUSES)
      .findOne(tenantFilter(ctx, { code: input.code }), { session });
    if (existing) {
      throw new ConflictError(`Warehouse code "${input.code}" already exists.`);
    }

    const doc = {
      companyId: ctx.companyId,
      code: input.code,
      name: input.name,
      city: input.city,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    const res = await db
      .collection(COLLECTIONS.WAREHOUSES)
      .insertOne(doc, { session });
    doc._id = res.insertedId;

    const products = await db
      .collection(COLLECTIONS.PRODUCTS)
      .find(tenantFilter(ctx), { projection: { _id: 1 }, session })
      .toArray();

    if (products.length > 0) {
      await db.collection(COLLECTIONS.STOCK_BALANCES).insertMany(
        products.map((p) => ({
          companyId: ctx.companyId,
          productId: p._id,
          warehouseId: doc._id,
          available: 0,
          reserved: 0,
          updatedAt: now,
        })),
        { session }
      );
    }

    return doc;
  });
}

/**
 * Returns distinct product categories for the caller's company.
 * @param {any} ctx
 */
export async function listCategories(ctx) {
  const db = await getDb();
  const categories = await db
    .collection(COLLECTIONS.PRODUCTS)
    .distinct("category", tenantFilter(ctx, { isActive: true }));
  return categories.sort();
}

/**
 * Fast, tenant-scoped, paginated inventory query returning products with
 * per-warehouse available, reserved, and totalStock breakdowns.
 * @param {any} ctx
 * @param {{ page: number, limit: number, search: string, category: string, warehouseId: string, lowStock: boolean }} query
 */
export async function listInventory(ctx, query) {
  const db = await getDb();
  const warehouses = await listWarehouses(ctx);
  const warehouseMap = new Map(warehouses.map((w) => [w._id.toHexString(), w]));

  const filterWarehouseId = query.warehouseId
    ? toObjectId(query.warehouseId, "warehouseId")
    : null;
  if (filterWarehouseId && !warehouseMap.has(filterWarehouseId.toHexString())) {
    throw new NotFoundError("Warehouse not found");
  }

  const productMatch = tenantFilter(ctx, { isActive: true });
  if (query.category) {
    productMatch.category = query.category;
  }
  if (query.search) {
    productMatch.searchText = { $regex: escapeRegex(query.search.toLowerCase()) };
  }

  const pipeline = [
    { $match: productMatch },
    {
      $lookup: {
        from: COLLECTIONS.STOCK_BALANCES,
        let: { prodId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$companyId", ctx.companyId] },
                  { $eq: ["$productId", "$$prodId"] },
                  ...(filterWarehouseId
                    ? [{ $eq: ["$warehouseId", filterWarehouseId] }]
                    : []),
                ],
              },
            },
          },
          {
            $project: {
              _id: 0,
              warehouseId: 1,
              available: 1,
              reserved: 1,
            },
          },
        ],
        as: "balances",
      },
    },
    {
      $addFields: {
        totalAvailable: { $sum: "$balances.available" },
        totalReserved: { $sum: "$balances.reserved" },
        hasLowStockWarehouse: {
          $anyElementTrue: {
            $map: {
              input: "$balances",
              as: "b",
              in: { $lte: ["$$b.available", "$reorderLevel"] },
            },
          },
        },
      },
    },
  ];

  if (query.lowStock) {
    pipeline.push({ $match: { hasLowStockWarehouse: true } });
  }

  pipeline.push(
    { $sort: { sku: 1 } },
    {
      $facet: {
        items: [
          { $skip: (query.page - 1) * query.limit },
          { $limit: query.limit },
        ],
        meta: [{ $count: "total" }],
      },
    }
  );

  const [result] = await db
    .collection(COLLECTIONS.PRODUCTS)
    .aggregate(pipeline)
    .toArray();

  const total = result?.meta?.[0]?.total || 0;
  const items = (result?.items || []).map((p) => {
    const balancesByWh = (p.balances || []).map((b) => {
      const wh = warehouseMap.get(b.warehouseId.toHexString());
      return {
        warehouseId: b.warehouseId,
        warehouseCode: wh?.code || "",
        warehouseName: wh?.name || "",
        available: b.available,
        reserved: b.reserved,
        totalStock: b.available + b.reserved,
        isLowStock: b.available <= p.reorderLevel,
      };
    });

    balancesByWh.sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode));

    return {
      _id: p._id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      price: p.price,
      reorderLevel: p.reorderLevel,
      totalAvailable: p.totalAvailable,
      totalReserved: p.totalReserved,
      totalStock: p.totalAvailable + p.totalReserved,
      hasLowStock: p.hasLowStockWarehouse,
      balances: balancesByWh,
      updatedAt: p.updatedAt,
    };
  });

  const categories = await listCategories(ctx);

  return {
    items,
    warehouses,
    categories,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

/**
 * Fetches one product with per-warehouse balances and recent stock movements.
 * Returns 404 when missing or belonging to another tenant.
 * @param {any} ctx
 * @param {string} productIdStr
 */
export async function getProductDetail(ctx, productIdStr) {
  const db = await getDb();
  const productId = toObjectId(productIdStr, "productId");

  const product = await db
    .collection(COLLECTIONS.PRODUCTS)
    .findOne(tenantFilter(ctx, { _id: productId }));
  if (!product) {
    throw new NotFoundError("Product not found");
  }

  const [warehouses, rawBalances, movements] = await Promise.all([
    listWarehouses(ctx),
    db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .find(tenantFilter(ctx, { productId }))
      .toArray(),
    db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .find(tenantFilter(ctx, { productId }))
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
  ]);

  const balMap = new Map(rawBalances.map((b) => [b.warehouseId.toHexString(), b]));
  const whMap = new Map(warehouses.map((w) => [w._id.toHexString(), w]));

  const balances = warehouses.map((wh) => {
    const b = balMap.get(wh._id.toHexString());
    const available = b?.available ?? 0;
    const reserved = b?.reserved ?? 0;
    return {
      warehouseId: wh._id,
      warehouseCode: wh.code,
      warehouseName: wh.name,
      city: wh.city,
      available,
      reserved,
      totalStock: available + reserved,
      isLowStock: available <= product.reorderLevel,
    };
  });

  const enrichedMovements = movements.map((m) => ({
    ...m,
    warehouseCode: whMap.get(m.warehouseId.toHexString())?.code || "",
    warehouseName: whMap.get(m.warehouseId.toHexString())?.name || "",
  }));

  return {
    product,
    balances,
    movements: enrichedMovements,
  };
}

/**
 * Creates a product (Admin only) and initializes stock_balances across every
 * active warehouse inside a single transaction.
 * @param {any} ctx
 * @param {any} input
 */
export async function createProduct(ctx, input) {
  assertRole(ctx, [ROLES.ADMIN]);
  const db = await getDb();
  const now = new Date();

  return runInTransaction(async (session) => {
    const dup = await db
      .collection(COLLECTIONS.PRODUCTS)
      .findOne(tenantFilter(ctx, { sku: input.sku }), { session });
    if (dup) {
      throw new ConflictError(`SKU "${input.sku}" already exists in your company.`);
    }

    const warehouses = await db
      .collection(COLLECTIONS.WAREHOUSES)
      .find(tenantFilter(ctx, { isActive: true }), { session })
      .toArray();
    const whIds = new Set(warehouses.map((w) => w._id.toHexString()));

    const initialMap = new Map();
    for (const item of input.initialStock || []) {
      const wid = toObjectId(item.warehouseId, "warehouseId");
      if (!whIds.has(wid.toHexString())) {
        throw new NotFoundError("Warehouse not found");
      }
      initialMap.set(wid.toHexString(), item.available);
    }

    const productDoc = {
      companyId: ctx.companyId,
      sku: input.sku,
      name: input.name,
      category: input.category,
      price: input.price,
      reorderLevel: input.reorderLevel,
      searchText: `${input.sku} ${input.name} ${input.category}`.toLowerCase(),
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    const insertRes = await db
      .collection(COLLECTIONS.PRODUCTS)
      .insertOne(productDoc, { session });
    productDoc._id = insertRes.insertedId;

    if (warehouses.length > 0) {
      const balances = warehouses.map((wh) => ({
        companyId: ctx.companyId,
        productId: productDoc._id,
        warehouseId: wh._id,
        available: initialMap.get(wh._id.toHexString()) || 0,
        reserved: 0,
        updatedAt: now,
      }));
      await db
        .collection(COLLECTIONS.STOCK_BALANCES)
        .insertMany(balances, { session });

      const movements = balances
        .filter((b) => b.available > 0)
        .map((b) => ({
          companyId: ctx.companyId,
          productId: productDoc._id,
          warehouseId: b.warehouseId,
          orderId: null,
          actorId: ctx.userId,
          actorName: ctx.name || ctx.email,
          action: "OPENING_STOCK",
          reason: "Initial stock on product creation",
          availableDelta: b.available,
          reservedDelta: 0,
          balanceAfterAvailable: b.available,
          balanceAfterReserved: 0,
          createdAt: now,
        }));

      if (movements.length > 0) {
        await db
          .collection(COLLECTIONS.STOCK_MOVEMENTS)
          .insertMany(movements, { session });
      }
    }

    return productDoc;
  });
}

/**
 * Updates product metadata (Admin only). Strictly tenant-scoped (404 across tenants).
 * @param {any} ctx
 * @param {string} productIdStr
 * @param {any} input
 */
export async function updateProduct(ctx, productIdStr, input) {
  assertRole(ctx, [ROLES.ADMIN]);
  const db = await getDb();
  const productId = toObjectId(productIdStr, "productId");

  const existing = await db
    .collection(COLLECTIONS.PRODUCTS)
    .findOne(tenantFilter(ctx, { _id: productId }));
  if (!existing) {
    throw new NotFoundError("Product not found");
  }

  const nextName = input.name ?? existing.name;
  const nextCategory = input.category ?? existing.category;
  const updates = {
    ...input,
    searchText: `${existing.sku} ${nextName} ${nextCategory}`.toLowerCase(),
    updatedAt: new Date(),
  };

  const updated = await db
    .collection(COLLECTIONS.PRODUCTS)
    .findOneAndUpdate(
      tenantFilter(ctx, { _id: productId }),
      { $set: updates },
      { returnDocument: "after" }
    );

  if (!updated) {
    throw new NotFoundError("Product not found");
  }
  return updated;
}

/**
 * Atomically adjusts available stock for a product in a warehouse (Admin or Warehouse only).
 * Guards available >= 0 on decrements and writes an immutable stock_movements entry
 * in the same MongoDB transaction.
 * @param {any} ctx
 * @param {{ productId: string, warehouseId: string, delta: number, reason: string }} input
 */
export async function adjustStock(ctx, input) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.WAREHOUSE]);
  const db = await getDb();
  const productId = toObjectId(input.productId, "productId");
  const warehouseId = toObjectId(input.warehouseId, "warehouseId");
  const delta = input.delta;
  const now = new Date();

  return runInTransaction(async (session) => {
    const [product, warehouse] = await Promise.all([
      db
        .collection(COLLECTIONS.PRODUCTS)
        .findOne(tenantFilter(ctx, { _id: productId }), { session }),
      db
        .collection(COLLECTIONS.WAREHOUSES)
        .findOne(tenantFilter(ctx, { _id: warehouseId }), { session }),
    ]);

    if (!product) throw new NotFoundError("Product not found");
    if (!warehouse) throw new NotFoundError("Warehouse not found");

    const filter = tenantFilter(ctx, { productId, warehouseId });
    if (delta < 0) {
      filter.available = { $gte: Math.abs(delta) };
    }

    const updatedBalance = await db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .findOneAndUpdate(
        filter,
        {
          $inc: { available: delta },
          $set: { updatedAt: now },
        },
        { session, returnDocument: "after" }
      );

    if (!updatedBalance) {
      throw new ConflictError(
        delta < 0
          ? `Cannot reduce stock of ${product.sku} at ${warehouse.code} by ${Math.abs(delta)}: insufficient available stock.`
          : "Stock balance record not found for this product and warehouse."
      );
    }

    const movement = {
      companyId: ctx.companyId,
      productId,
      warehouseId,
      orderId: null,
      actorId: ctx.userId,
      actorName: ctx.name || ctx.email,
      action: "MANUAL_ADJUSTMENT",
      reason: input.reason,
      availableDelta: delta,
      reservedDelta: 0,
      balanceAfterAvailable: updatedBalance.available,
      balanceAfterReserved: updatedBalance.reserved,
      createdAt: now,
    };

    const movRes = await db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .insertOne(movement, { session });
    movement._id = movRes.insertedId;

    return {
      balance: {
        ...updatedBalance,
        totalStock: updatedBalance.available + updatedBalance.reserved,
      },
      movement,
    };
  });
}

/**
 * Lists paginated, tenant-scoped immutable stock movement ledger entries.
 * @param {any} ctx
 * @param {{ page: number, limit: number, productId: string, warehouseId: string, action: string }} query
 */
export async function listStockMovements(ctx, query) {
  const db = await getDb();
  const match = tenantFilter(ctx);

  if (query.productId) {
    match.productId = toObjectId(query.productId, "productId");
  }
  if (query.warehouseId) {
    match.warehouseId = toObjectId(query.warehouseId, "warehouseId");
  }
  if (query.action) {
    match.action = query.action;
  }

  const [total, movements, warehouses] = await Promise.all([
    db.collection(COLLECTIONS.STOCK_MOVEMENTS).countDocuments(match),
    db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .find(match)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
    listWarehouses(ctx),
  ]);

  const whMap = new Map(warehouses.map((w) => [w._id.toHexString(), w]));
  const productIds = [...new Set(movements.map((m) => m.productId.toHexString()))].map(
    (id) => toObjectId(id)
  );
  const products =
    productIds.length > 0
      ? await db
          .collection(COLLECTIONS.PRODUCTS)
          .find(tenantFilter(ctx, { _id: { $in: productIds } }), {
            projection: { sku: 1, name: 1 },
          })
          .toArray()
      : [];
  const prodMap = new Map(products.map((p) => [p._id.toHexString(), p]));

  const items = movements.map((m) => {
    const prod = prodMap.get(m.productId.toHexString());
    const wh = whMap.get(m.warehouseId.toHexString());
    return {
      ...m,
      sku: prod?.sku || "",
      productName: prod?.name || "",
      warehouseCode: wh?.code || "",
      warehouseName: wh?.name || "",
    };
  });

  return {
    items,
    warehouses,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
