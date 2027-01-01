import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COLLECTIONS } from "@/lib/collections";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { seedDatabase } from "@/lib/seed-data";
import {
  adjustStock,
  createProduct,
  getProductDetail,
  listInventory,
  listStockMovements,
  listWarehouses,
  updateProduct,
} from "@/services/inventory";
import { getTestUserContext, startTestReplicaSet } from "./helpers/test-db";

let env;
let apexAdmin;
let apexSales;
let apexWarehouse;
let meridianAdmin;

beforeAll(async () => {
  env = await startTestReplicaSet("opervia_inv_test");
  await seedDatabase(env.db);
  apexAdmin = await getTestUserContext(env.db, "admin@apexretail.demo");
  apexSales = await getTestUserContext(env.db, "sales@apexretail.demo");
  apexWarehouse = await getTestUserContext(env.db, "warehouse@apexretail.demo");
  meridianAdmin = await getTestUserContext(env.db, "admin@meridiangoods.demo");
});

afterAll(async () => {
  if (env) await env.stop();
});

describe("seed script idempotency & stock consistency", () => {
  it("seeds exact target volumes and does not duplicate on rerun", async () => {
    const db = env.db;
    const before = {
      companies: await db.collection(COLLECTIONS.COMPANIES).countDocuments(),
      warehouses: await db.collection(COLLECTIONS.WAREHOUSES).countDocuments(),
      users: await db.collection(COLLECTIONS.USERS).countDocuments(),
      products: await db.collection(COLLECTIONS.PRODUCTS).countDocuments(),
      customers: await db.collection(COLLECTIONS.CUSTOMERS).countDocuments(),
      orders: await db.collection(COLLECTIONS.ORDERS).countDocuments(),
      balances: await db.collection(COLLECTIONS.STOCK_BALANCES).countDocuments(),
      movements: await db.collection(COLLECTIONS.STOCK_MOVEMENTS).countDocuments(),
    };

    expect(before.companies).toBe(2);
    expect(before.warehouses).toBe(4);
    expect(before.users).toBe(6);
    expect(before.products).toBe(240);
    expect(before.customers).toBe(60);
    expect(before.orders).toBe(2100);
    expect(before.balances).toBe(480);

    // Run seed a second time
    await seedDatabase(db);

    const after = {
      companies: await db.collection(COLLECTIONS.COMPANIES).countDocuments(),
      warehouses: await db.collection(COLLECTIONS.WAREHOUSES).countDocuments(),
      users: await db.collection(COLLECTIONS.USERS).countDocuments(),
      products: await db.collection(COLLECTIONS.PRODUCTS).countDocuments(),
      customers: await db.collection(COLLECTIONS.CUSTOMERS).countDocuments(),
      orders: await db.collection(COLLECTIONS.ORDERS).countDocuments(),
      balances: await db.collection(COLLECTIONS.STOCK_BALANCES).countDocuments(),
      movements: await db.collection(COLLECTIONS.STOCK_MOVEMENTS).countDocuments(),
    };

    expect(after).toEqual(before);
  });

  it("backs every seeded Approved/Packed order line with non-negative reserved stock", async () => {
    const db = env.db;
    const activeOrders = await db
      .collection(COLLECTIONS.ORDERS)
      .find({ status: { $in: ["Approved", "Packed"] } })
      .toArray();

    const requiredReserved = new Map();
    for (const order of activeOrders) {
      for (const item of order.items) {
        const key = `${order.companyId.toHexString()}:${item.productId.toHexString()}:${item.warehouseId.toHexString()}`;
        requiredReserved.set(key, (requiredReserved.get(key) || 0) + item.quantity);
      }
    }

    const balances = await db.collection(COLLECTIONS.STOCK_BALANCES).find().toArray();
    for (const bal of balances) {
      expect(bal.available).toBeGreaterThanOrEqual(0);
      expect(bal.reserved).toBeGreaterThanOrEqual(0);
      const key = `${bal.companyId.toHexString()}:${bal.productId.toHexString()}:${bal.warehouseId.toHexString()}`;
      expect(bal.reserved).toBeGreaterThanOrEqual(requiredReserved.get(key) || 0);
    }
  });
});

describe("inventory service: RBAC, tenancy, transactions & queries", () => {
  it("enforces role permissions for product creation and stock adjustments", async () => {
    await expect(
      createProduct(apexSales, {
        sku: "SALES-DENY-1",
        name: "Unauthorized Item",
        category: "Snacks",
        price: 100,
        reorderLevel: 5,
        initialStock: [],
      })
    ).rejects.toThrow(ForbiddenError);

    await expect(
      createProduct(apexWarehouse, {
        sku: "WH-DENY-1",
        name: "Unauthorized Item",
        category: "Snacks",
        price: 100,
        reorderLevel: 5,
        initialStock: [],
      })
    ).rejects.toThrow(ForbiddenError);
  });

  it("allows duplicate SKUs across companies but rejects duplicates inside same company", async () => {
    const apexWh = (await listWarehouses(apexAdmin))[0];
    const meridianWh = (await listWarehouses(meridianAdmin))[0];

    const prodA = await createProduct(apexAdmin, {
      sku: "SHARED-SKU-01",
      name: "Apex Shared Product",
      category: "Beverages",
      price: 250,
      reorderLevel: 10,
      initialStock: [{ warehouseId: apexWh._id.toHexString(), available: 20 }],
    });
    expect(prodA.sku).toBe("SHARED-SKU-01");

    await expect(
      createProduct(apexAdmin, {
        sku: "SHARED-SKU-01",
        name: "Duplicate Apex SKU",
        category: "Beverages",
        price: 300,
        reorderLevel: 10,
        initialStock: [],
      })
    ).rejects.toThrow(ConflictError);

    const prodB = await createProduct(meridianAdmin, {
      sku: "SHARED-SKU-01",
      name: "Meridian Shared Product",
      category: "Beverages",
      price: 260,
      reorderLevel: 10,
      initialStock: [{ warehouseId: meridianWh._id.toHexString(), available: 15 }],
    });
    expect(prodB._id.equals(prodA._id)).toBe(false);
  });

  it("blocks cross-tenant reads, edits, and stock adjustments with 404", async () => {
    const apexInv = await listInventory(apexAdmin, {
      page: 1,
      limit: 5,
      search: "",
      category: "",
      warehouseId: "",
      lowStock: false,
    });
    const apexProdId = apexInv.items[0]._id.toHexString();
    const apexWhId = apexInv.warehouses[0]._id.toHexString();

    await expect(getProductDetail(meridianAdmin, apexProdId)).rejects.toThrow(
      NotFoundError
    );
    await expect(
      updateProduct(meridianAdmin, apexProdId, { name: "Hacked Name" })
    ).rejects.toThrow(NotFoundError);
    await expect(
      adjustStock(meridianAdmin, {
        productId: apexProdId,
        warehouseId: apexWhId,
        delta: 10,
        reason: "Cross-tenant attempt",
      })
    ).rejects.toThrow(NotFoundError);
  });

  it("performs transactional stock adjustments and blocks negative balances", async () => {
    const apexWh = (await listWarehouses(apexAdmin))[0];
    const prod = await createProduct(apexAdmin, {
      sku: "ADJ-TEST-01",
      name: "Adjustment Test SKU",
      category: "Kitchen",
      price: 499,
      reorderLevel: 5,
      initialStock: [{ warehouseId: apexWh._id.toHexString(), available: 10 }],
    });

    // Sales cannot adjust stock
    await expect(
      adjustStock(apexSales, {
        productId: prod._id.toHexString(),
        warehouseId: apexWh._id.toHexString(),
        delta: 5,
        reason: "Sales try",
      })
    ).rejects.toThrow(ForbiddenError);

    // Warehouse can adjust up
    const incRes = await adjustStock(apexWarehouse, {
      productId: prod._id.toHexString(),
      warehouseId: apexWh._id.toHexString(),
      delta: 15,
      reason: "Restock delivery",
    });
    expect(incRes.balance.available).toBe(25);
    expect(incRes.movement.action).toBe("MANUAL_ADJUSTMENT");
    expect(incRes.movement.availableDelta).toBe(15);

    const movCountBefore = await env.db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .countDocuments({ companyId: apexAdmin.companyId, productId: prod._id });

    // Reducing more than available (30 > 25) must abort cleanly with 409
    await expect(
      adjustStock(apexWarehouse, {
        productId: prod._id.toHexString(),
        warehouseId: apexWh._id.toHexString(),
        delta: -30,
        reason: "Too big write-off",
      })
    ).rejects.toThrow(ConflictError);

    const detail = await getProductDetail(apexAdmin, prod._id.toHexString());
    const whBal = detail.balances.find((b) => b.warehouseId.equals(apexWh._id));
    expect(whBal.available).toBe(25);

    const movCountAfter = await env.db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .countDocuments({ companyId: apexAdmin.companyId, productId: prod._id });
    expect(movCountAfter).toBe(movCountBefore);
  });

  it("filters, searches, and paginates tenant-scoped inventory and movements", async () => {
    const lowStockRes = await listInventory(apexAdmin, {
      page: 1,
      limit: 50,
      search: "",
      category: "",
      warehouseId: "",
      lowStock: true,
    });
    expect(lowStockRes.items.length).toBeGreaterThan(0);
    expect(lowStockRes.items.every((p) => p.hasLowStock)).toBe(true);

    const searchRes = await listInventory(apexAdmin, {
      page: 1,
      limit: 10,
      search: "APX-0001",
      category: "",
      warehouseId: "",
      lowStock: false,
    });
    expect(searchRes.items).toHaveLength(1);
    expect(searchRes.items[0].sku).toBe("APX-0001");

    const movRes = await listStockMovements(apexAdmin, {
      page: 1,
      limit: 10,
      productId: "",
      warehouseId: "",
      action: "MANUAL_ADJUSTMENT",
    });
    expect(movRes.items.length).toBeGreaterThanOrEqual(1);
    expect(movRes.items.every((m) => m.companyId.equals(apexAdmin.companyId))).toBe(
      true
    );
  });
});
