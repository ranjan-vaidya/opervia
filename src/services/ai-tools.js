import { getDb } from "@/lib/db";
import { COLLECTIONS } from "@/lib/collections";
import { assertRole, ROLES, tenantFilter } from "@/lib/authz";
import { ORDER_STATUS } from "@/lib/order-constants";
import { serializeDoc } from "@/lib/serialize";

const PENDING_STATUSES = [
  ORDER_STATUS.DRAFT,
  ORDER_STATUS.SUBMITTED,
  ORDER_STATUS.APPROVED,
  ORDER_STATUS.PACKED,
];

/**
 * Extracts a numeric currency threshold from a natural-language question.
 * Examples:
 *  - "Show pending orders above 50,000" -> 50000
 *  - "pending orders over 50k"          -> 50000
 *  - "orders above 1.5 lakh"            -> 150000
 * @param {string} question
 * @returns {number | null}
 */
export function parseAmountThreshold(question) {
  const lower = (question || "").toLowerCase();
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|l)\b/);
  if (lakhMatch) {
    return Math.round(Number(lakhMatch[1]) * 100_000);
  }
  const kMatch = lower.match(/(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) {
    return Math.round(Number(kMatch[1]) * 1_000);
  }
  const numMatch = lower.match(
    /(?:above|over|greater than|more than|>=?)\s*[₹$inr\s]*([\d,]+(?:\.\d+)?)/
  );
  if (numMatch) {
    const val = Number(numMatch[1].replace(/,/g, ""));
    return Number.isFinite(val) ? val : null;
  }
  const bareMatch = lower.match(/[\d]{1,3}(?:,\d{2,3})+(?:\.\d+)?/);
  if (bareMatch) {
    const val = Number(bareMatch[0].replace(/,/g, ""));
    return Number.isFinite(val) ? val : null;
  }
  return null;
}

/**
 * Fixed, tenant-scoped server query functions.
 * OpenRouter NEVER writes raw MongoDB queries or picks companyId.
 */
async function getLowStockRisk(db, ctx) {
  const rows = await db
    .collection(COLLECTIONS.STOCK_BALANCES)
    .aggregate([
      { $match: { companyId: ctx.companyId } },
      {
        $lookup: {
          from: COLLECTIONS.PRODUCTS,
          localField: "productId",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      {
        $match: {
          "product.companyId": ctx.companyId,
          "product.isActive": true,
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.WAREHOUSES,
          localField: "warehouseId",
          foreignField: "_id",
          as: "warehouse",
        },
      },
      { $unwind: "$warehouse" },
      {
        $addFields: {
          gapToReorder: { $subtract: ["$available", "$product.reorderLevel"] },
          runoutRatio: {
            $cond: [
              { $gt: ["$product.reorderLevel", 0] },
              { $divide: ["$available", "$product.reorderLevel"] },
              "$available",
            ],
          },
        },
      },
      { $sort: { available: 1, runoutRatio: 1, gapToReorder: 1 } },
      { $limit: 10 },
      {
        $project: {
          _id: 0,
          sku: "$product.sku",
          name: "$product.name",
          category: "$product.category",
          warehouseCode: "$warehouse.code",
          warehouseName: "$warehouse.name",
          available: 1,
          reserved: 1,
          reorderLevel: "$product.reorderLevel",
          gapToReorder: 1,
        },
      },
    ])
    .toArray();

  return { tool: "low_stock_risk", rows };
}

async function getWarehouseStockSummary(db, ctx) {
  const rows = await db
    .collection(COLLECTIONS.STOCK_BALANCES)
    .aggregate([
      { $match: { companyId: ctx.companyId } },
      {
        $group: {
          _id: "$warehouseId",
          totalAvailable: { $sum: "$available" },
          totalReserved: { $sum: "$reserved" },
          skuCount: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: COLLECTIONS.WAREHOUSES,
          localField: "_id",
          foreignField: "_id",
          as: "warehouse",
        },
      },
      { $unwind: "$warehouse" },
      { $sort: { "warehouse.code": 1 } },
      {
        $project: {
          _id: 0,
          warehouseCode: "$warehouse.code",
          warehouseName: "$warehouse.name",
          city: "$warehouse.city",
          skuCount: 1,
          totalAvailable: 1,
          totalReserved: 1,
          totalStock: { $add: ["$totalAvailable", "$totalReserved"] },
        },
      },
    ])
    .toArray();

  return { tool: "warehouse_stock_summary", rows };
}

async function getRecentStockMovements(db, ctx) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.WAREHOUSE]);
  const rows = await db
    .collection(COLLECTIONS.STOCK_MOVEMENTS)
    .find(tenantFilter(ctx), {
      projection: {
        _id: 0,
        action: 1,
        reason: 1,
        actorName: 1,
        availableDelta: 1,
        reservedDelta: 1,
        createdAt: 1,
      },
    })
    .sort({ createdAt: -1 })
    .limit(12)
    .toArray();

  return { tool: "recent_stock_movements", rows: serializeDoc(rows) };
}

async function getFulfillmentQueue(db, ctx) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.WAREHOUSE]);
  // Intentionally omits financial totals so Warehouse users only see fulfillment units
  const rows = await db
    .collection(COLLECTIONS.ORDERS)
    .find(
      tenantFilter(ctx, {
        status: { $in: [ORDER_STATUS.APPROVED, ORDER_STATUS.PACKED] },
      }),
      {
        projection: {
          _id: 0,
          orderNumber: 1,
          customerName: 1,
          status: 1,
          items: 1,
          updatedAt: 1,
        },
      }
    )
    .sort({ updatedAt: -1 })
    .limit(12)
    .toArray();

  const summary = rows.map((o) => ({
    orderNumber: o.orderNumber,
    customerName: o.customerName,
    status: o.status,
    lineItems: o.items?.length || 0,
    totalUnits: (o.items || []).reduce((acc, it) => acc + (it.quantity || 0), 0),
    updatedAt: o.updatedAt,
  }));

  return { tool: "fulfillment_queue", rows: serializeDoc(summary) };
}

async function getPendingOrdersAbove(db, ctx, minAmount) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.SALES]);
  const threshold = minAmount ?? 0;

  const [count, rows] = await Promise.all([
    db.collection(COLLECTIONS.ORDERS).countDocuments(
      tenantFilter(ctx, {
        status: { $in: PENDING_STATUSES },
        totalAmount: { $gte: threshold },
      })
    ),
    db
      .collection(COLLECTIONS.ORDERS)
      .find(
        tenantFilter(ctx, {
          status: { $in: PENDING_STATUSES },
          totalAmount: { $gte: threshold },
        }),
        {
          projection: {
            _id: 0,
            orderNumber: 1,
            customerName: 1,
            status: 1,
            totalAmount: 1,
            createdAt: 1,
          },
        }
      )
      .sort({ totalAmount: -1 })
      .limit(12)
      .toArray(),
  ]);

  return {
    tool: "pending_orders_above",
    threshold,
    totalMatching: count,
    rows: serializeDoc(rows),
  };
}

async function getTopProducts(db, ctx) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.SALES]);
  const rows = await db
    .collection(COLLECTIONS.ORDERS)
    .aggregate([
      {
        $match: {
          companyId: ctx.companyId,
          status: { $nin: [ORDER_STATUS.REJECTED, ORDER_STATUS.CANCELLED] },
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          sku: { $first: "$items.sku" },
          name: { $first: "$items.name" },
          unitsSold: { $sum: "$items.quantity" },
          revenue: {
            $sum: { $multiply: ["$items.quantity", "$items.unitPrice"] },
          },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 10 },
      { $project: { _id: 0, sku: 1, name: 1, unitsSold: 1, revenue: 1 } },
    ])
    .toArray();

  return { tool: "top_products", rows };
}

async function getOrderOverview(db, ctx) {
  assertRole(ctx, [ROLES.ADMIN, ROLES.SALES]);
  const rows = await db
    .collection(COLLECTIONS.ORDERS)
    .aggregate([
      { $match: { companyId: ctx.companyId } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          totalValue: { $sum: "$totalAmount" },
        },
      },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, status: "$_id", count: 1, totalValue: 1 } },
    ])
    .toArray();

  return { tool: "order_overview", rows };
}

/**
 * Deterministically routes a user's question to fixed, tenant- and role-scoped
 * database query tools. Enforces server-side RBAC before calling the LLM.
 *
 * @param {any} ctx
 * @param {string} question
 */
export async function routeAssistantQuestion(ctx, question) {
  const db = await getDb();
  const q = question.toLowerCase().trim();
  const role = ctx.role;

  // Handle simple greetings / help prompts naturally without dumping raw DB tables
  const isGreeting =
    /^(hi|hello|hey|hii|heya|yo|good morning|good afternoon|good evening|thanks|thank you|ok|okay|help|what can you do|who are you)[\s!.?]*$/i.test(
      q
    );
  if (isGreeting) {
    return {
      denied: false,
      deniedReason: "",
      greeting: true,
      toolsUsed: [],
      results: [],
    };
  }

  const asksFinancial =
    /\b(revenue|sales|value|above|over|worth|total order|profit|earning|top product|best seller|top selling)\b/.test(
      q
    ) || parseAmountThreshold(question) !== null;
  const asksPendingOrders =
    /\b(pending|awaiting|open order|submitted|draft|order)\b/.test(q);
  const asksFulfillment = /\b(pack|dispatch|ship|fulfill|queue|ready)\b/.test(q);
  const asksLowStock =
    /\b(run out|low stock|out of stock|reorder|shortage|stockout|deplet|urgent)\b/.test(
      q
    );
  const asksWarehouse = /\b(warehouse|hub|balance|inventory|available|reserved)\b/.test(
    q
  );
  const asksMovements = /\b(movement|ledger|history|adjust|audit|change)\b/.test(q);
  const asksTopProducts = /\b(top|best|popular|highest revenue)\b/.test(q);

  // Enforce strict role boundary: Warehouse cannot query financial order values / revenue
  if (role === ROLES.WAREHOUSE && asksFinancial) {
    return {
      denied: true,
      deniedReason:
        "Warehouse role cannot access financial order values, revenue totals, or price-threshold queries. Ask about low stock, warehouse balances, orders ready to pack/dispatch, or stock movements instead.",
      toolsUsed: [],
      results: [],
    };
  }

  // Sales cannot query internal manual stock movement audit trail
  if (role === ROLES.SALES && asksMovements && !asksPendingOrders && !asksTopProducts) {
    return {
      denied: true,
      deniedReason:
        "Sales role cannot inspect the internal warehouse stock movement ledger. Ask about pending orders, order totals, top products, or low-stock availability instead.",
      toolsUsed: [],
      results: [],
    };
  }

  const results = [];
  const toolsUsed = [];

  const runTool = async (name, fn) => {
    toolsUsed.push(name);
    results.push(await fn());
  };

  if (asksLowStock) {
    await runTool("low_stock_risk", () => getLowStockRisk(db, ctx));
  }

  if (asksTopProducts && role !== ROLES.WAREHOUSE) {
    await runTool("top_products", () => getTopProducts(db, ctx));
  }

  if (asksFulfillment && (role === ROLES.ADMIN || role === ROLES.WAREHOUSE)) {
    await runTool("fulfillment_queue", () => getFulfillmentQueue(db, ctx));
  }

  if (asksPendingOrders && role !== ROLES.WAREHOUSE && !asksFulfillment) {
    const threshold = parseAmountThreshold(question);
    if (threshold !== null) {
      await runTool("pending_orders_above", () =>
        getPendingOrdersAbove(db, ctx, threshold)
      );
    } else {
      await runTool("order_overview", () => getOrderOverview(db, ctx));
    }
  }

  if (asksMovements && (role === ROLES.ADMIN || role === ROLES.WAREHOUSE)) {
    await runTool("recent_stock_movements", () =>
      getRecentStockMovements(db, ctx)
    );
  }

  if (asksWarehouse && !toolsUsed.includes("low_stock_risk")) {
    await runTool("warehouse_stock_summary", () =>
      getWarehouseStockSummary(db, ctx)
    );
  }

  // Safe default context if question is general
  if (results.length === 0) {
    if (role === ROLES.WAREHOUSE) {
      await runTool("low_stock_risk", () => getLowStockRisk(db, ctx));
      await runTool("fulfillment_queue", () => getFulfillmentQueue(db, ctx));
    } else {
      await runTool("low_stock_risk", () => getLowStockRisk(db, ctx));
      await runTool("order_overview", () => getOrderOverview(db, ctx));
    }
  }

  return {
    denied: false,
    deniedReason: "",
    toolsUsed,
    results,
  };
}

/**
 * Persists an AI request telemetry record in ai_usage_logs.
 */
export async function logAiUsage({
  ctx,
  model,
  promptSummary,
  toolsUsed = [],
  promptTokens = null,
  completionTokens = null,
  totalTokens = null,
  usageAvailable = false,
  status = "ok",
  latencyMs = 0,
  errorCode = null,
}) {
  const db = await getDb();
  await db.collection(COLLECTIONS.AI_USAGE_LOGS).insertOne({
    companyId: ctx.companyId,
    userId: ctx.userId,
    role: ctx.role,
    model: model || "",
    promptSummary: (promptSummary || "").slice(0, 120),
    toolsUsed,
    promptTokens,
    completionTokens,
    totalTokens,
    usageAvailable,
    status,
    latencyMs,
    errorCode,
    createdAt: new Date(),
  });
}

/**
 * Returns tenant-scoped AI token usage summary & recent logs (Admin only).
 */
export async function getAiUsageSummary(ctx) {
  assertRole(ctx, [ROLES.ADMIN]);
  const db = await getDb();
  const companyId = ctx.companyId;

  const [totalsAgg, recentLogs] = await Promise.all([
    db
      .collection(COLLECTIONS.AI_USAGE_LOGS)
      .aggregate([
        { $match: { companyId } },
        {
          $group: {
            _id: null,
            totalRequests: { $sum: 1 },
            totalPromptTokens: { $sum: { $ifNull: ["$promptTokens", 0] } },
            totalCompletionTokens: { $sum: { $ifNull: ["$completionTokens", 0] } },
            totalTokens: { $sum: { $ifNull: ["$totalTokens", 0] } },
            errorCount: {
              $sum: { $cond: [{ $ne: ["$status", "ok"] }, 1, 0] },
            },
          },
        },
      ])
      .toArray(),
    db
      .collection(COLLECTIONS.AI_USAGE_LOGS)
      .find(tenantFilter(ctx))
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
  ]);

  const totals = totalsAgg[0] || {
    totalRequests: 0,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    totalTokens: 0,
    errorCount: 0,
  };

  return {
    totals: {
      totalRequests: totals.totalRequests,
      totalPromptTokens: totals.totalPromptTokens,
      totalCompletionTokens: totals.totalCompletionTokens,
      totalTokens: totals.totalTokens,
      errorCount: totals.errorCount,
    },
    logs: serializeDoc(recentLogs),
  };
}
