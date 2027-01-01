import { getDb } from "@/lib/db";
import { COLLECTIONS } from "@/lib/collections";
import { tenantFilter } from "@/lib/authz";
import { ORDER_STATUS } from "@/lib/order-constants";

const REVENUE_EXCLUDED_STATUSES = [ORDER_STATUS.REJECTED, ORDER_STATUS.CANCELLED];
const PENDING_STATUSES = [
  ORDER_STATUS.DRAFT,
  ORDER_STATUS.SUBMITTED,
  ORDER_STATUS.APPROVED,
  ORDER_STATUS.PACKED,
];

/**
 * Computes live, strictly tenant-scoped MongoDB dashboard metrics for the suite home screen.
 * @param {any} ctx
 */
export async function getDashboardData(ctx) {
  const db = await getDb();
  const companyId = ctx.companyId;

  const [
    orderStatusAgg,
    topProductsAgg,
    lowStockAgg,
    warehouseStockAgg,
    warehouses,
    recentOrders,
    recentMovements,
    totalProducts,
  ] = await Promise.all([
    // 1. Order counts & totals grouped by status
    db
      .collection(COLLECTIONS.ORDERS)
      .aggregate([
        { $match: { companyId } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            value: { $sum: "$totalAmount" },
          },
        },
      ])
      .toArray(),

    // 2. Top selling products (excluding Rejected / Cancelled)
    db
      .collection(COLLECTIONS.ORDERS)
      .aggregate([
        {
          $match: {
            companyId,
            status: { $nin: REVENUE_EXCLUDED_STATUSES },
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
        { $limit: 6 },
      ])
      .toArray(),

    // 3. Low-stock alerts (available <= reorderLevel per warehouse)
    db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .aggregate([
        { $match: { companyId } },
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
            "product.companyId": companyId,
            "product.isActive": true,
            $expr: { $lte: ["$available", "$product.reorderLevel"] },
          },
        },
        {
          $addFields: {
            deficit: { $subtract: ["$product.reorderLevel", "$available"] },
          },
        },
        {
          $facet: {
            count: [{ $count: "total" }],
            items: [
              { $sort: { deficit: -1, available: 1 } },
              { $limit: 6 },
              {
                $project: {
                  productId: 1,
                  warehouseId: 1,
                  available: 1,
                  reserved: 1,
                  deficit: 1,
                  sku: "$product.sku",
                  name: "$product.name",
                  reorderLevel: "$product.reorderLevel",
                },
              },
            ],
          },
        },
      ])
      .toArray(),

    // 4. Stock totals grouped by warehouse
    db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .aggregate([
        { $match: { companyId } },
        {
          $group: {
            _id: "$warehouseId",
            available: { $sum: "$available" },
            reserved: { $sum: "$reserved" },
          },
        },
      ])
      .toArray(),

    // 5. Active warehouses
    db
      .collection(COLLECTIONS.WAREHOUSES)
      .find(tenantFilter(ctx, { isActive: true }))
      .sort({ code: 1 })
      .toArray(),

    // 6. Recent orders
    db
      .collection(COLLECTIONS.ORDERS)
      .find(tenantFilter(ctx), {
        projection: {
          orderNumber: 1,
          customerName: 1,
          status: 1,
          totalAmount: 1,
          updatedAt: 1,
        },
      })
      .sort({ updatedAt: -1 })
      .limit(6)
      .toArray(),

    // 7. Recent stock movements
    db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .find(tenantFilter(ctx))
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray(),

    // 8. Active products count
    db
      .collection(COLLECTIONS.PRODUCTS)
      .countDocuments(tenantFilter(ctx, { isActive: true })),
  ]);

  const whMap = new Map(warehouses.map((w) => [w._id.toHexString(), w]));
  const whTotalsMap = new Map(
    warehouseStockAgg.map((row) => [row._id.toHexString(), row])
  );

  // Order KPIs
  let totalOrderValue = 0;
  let totalOrders = 0;
  let pendingOrdersCount = 0;
  let pendingOrdersValue = 0;
  let submittedCount = 0;

  const statusBreakdown = {};
  for (const row of orderStatusAgg) {
    statusBreakdown[row._id] = { count: row.count, value: row.value };
    totalOrders += row.count;
    if (!REVENUE_EXCLUDED_STATUSES.includes(row._id)) {
      totalOrderValue += row.value;
    }
    if (PENDING_STATUSES.includes(row._id)) {
      pendingOrdersCount += row.count;
      pendingOrdersValue += row.value;
    }
    if (row._id === ORDER_STATUS.SUBMITTED) {
      submittedCount = row.count;
    }
  }

  // Warehouse summary
  let totalAvailableUnits = 0;
  let totalReservedUnits = 0;
  const warehouseSummary = warehouses.map((wh) => {
    const agg = whTotalsMap.get(wh._id.toHexString()) || {
      available: 0,
      reserved: 0,
    };
    totalAvailableUnits += agg.available;
    totalReservedUnits += agg.reserved;
    return {
      _id: wh._id,
      code: wh.code,
      name: wh.name,
      city: wh.city,
      available: agg.available,
      reserved: agg.reserved,
      totalStock: agg.available + agg.reserved,
    };
  });

  // Low-stock alerts
  const lowStockFacet = lowStockAgg[0] || { count: [], items: [] };
  const lowStockCount = lowStockFacet.count?.[0]?.total || 0;
  const lowStockItems = (lowStockFacet.items || []).map((item) => {
    const wh = whMap.get(item.warehouseId.toHexString());
    return {
      ...item,
      warehouseCode: wh?.code || "",
      warehouseName: wh?.name || "",
    };
  });

  // Enrich recent movements with SKU
  const movProdIds = [
    ...new Set(recentMovements.map((m) => m.productId.toHexString())),
  ];
  const movProducts =
    movProdIds.length > 0
      ? await db
          .collection(COLLECTIONS.PRODUCTS)
          .find(
            tenantFilter(ctx, {
              _id: { $in: recentMovements.map((m) => m.productId) },
            }),
            { projection: { sku: 1, name: 1 } }
          )
          .toArray()
      : [];
  const prodMap = new Map(movProducts.map((p) => [p._id.toHexString(), p]));

  const enrichedMovements = recentMovements.map((m) => ({
    ...m,
    sku: prodMap.get(m.productId.toHexString())?.sku || "",
    warehouseCode: whMap.get(m.warehouseId.toHexString())?.code || "",
  }));

  return {
    kpis: {
      totalOrderValue,
      totalOrders,
      pendingOrdersCount,
      pendingOrdersValue,
      submittedAwaitingApproval: submittedCount,
      lowStockCount,
      totalProducts,
      totalAvailableUnits,
      totalReservedUnits,
    },
    statusBreakdown,
    warehouseSummary,
    topProducts: topProductsAgg,
    lowStockItems,
    recentOrders,
    recentMovements: enrichedMovements,
  };
}
