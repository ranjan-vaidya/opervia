import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COLLECTIONS } from "@/lib/collections";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { seedDatabase } from "@/lib/seed-data";
import { createCustomer } from "@/services/customers";
import { createProduct, listWarehouses } from "@/services/inventory";
import { createOrder, getOrderDetail, transitionOrder } from "@/services/orders";
import { sortItemsCanonically } from "@/services/stockEngine";
import { getTestUserContext, startTestReplicaSet } from "./helpers/test-db";

let env;
let apexAdmin;
let apexSales;
let apexWarehouse;
let meridianAdmin;
let wh1;
let wh2;
let customerA;

beforeAll(async () => {
  env = await startTestReplicaSet("opervia_orders_test");
  await seedDatabase(env.db, {
    productsPerCompany: 10,
    customersPerCompany: 5,
    ordersPerCompany: 20,
  });

  apexAdmin = await getTestUserContext(env.db, "admin@apexretail.demo");
  apexSales = await getTestUserContext(env.db, "sales@apexretail.demo");
  apexWarehouse = await getTestUserContext(env.db, "warehouse@apexretail.demo");
  meridianAdmin = await getTestUserContext(env.db, "admin@meridiangoods.demo");

  const whs = await listWarehouses(apexAdmin);
  wh1 = whs[0];
  wh2 = whs[1];

  customerA = await createCustomer(apexSales, {
    name: "Test Retail Corner",
    contactName: "Maya Sen",
    email: "maya@testcorner.retail",
    phone: "+91-9876543210",
    city: "Mumbai",
    address: "42 Linking Road, Mumbai",
  });
});

afterAll(async () => {
  if (env) await env.stop();
});

async function makeProduct(sku, qtyWh1, qtyWh2 = 0, price = 500) {
  return createProduct(apexAdmin, {
    sku,
    name: `Product ${sku}`,
    category: "Beverages",
    price,
    reorderLevel: 5,
    initialStock: [
      { warehouseId: wh1._id.toHexString(), available: qtyWh1 },
      { warehouseId: wh2._id.toHexString(), available: qtyWh2 },
    ],
  });
}

async function getBalance(productId, warehouseId) {
  return env.db.collection(COLLECTIONS.STOCK_BALANCES).findOne({
    companyId: apexAdmin.companyId,
    productId,
    warehouseId,
  });
}

describe("Section D stock engine & order lifecycle", () => {
  it("sorts line items canonically by (productId, warehouseId)", async () => {
    const p1 = await makeProduct("SORT-1", 5);
    const p2 = await makeProduct("SORT-2", 5);
    const sorted = sortItemsCanonically([
      { productId: p2._id, warehouseId: wh2._id, quantity: 1 },
      { productId: p1._id, warehouseId: wh2._id, quantity: 1 },
      { productId: p1._id, warehouseId: wh1._id, quantity: 1 },
    ]);
    expect(sorted[0].productId.equals(sorted[1].productId) || sorted[0].productId.toHexString() < sorted[1].productId.toHexString()).toBe(true);
    if (sorted[0].productId.equals(sorted[1].productId)) {
      expect(sorted[0].warehouseId.toHexString() < sorted[1].warehouseId.toHexString()).toBe(true);
    }
  });

  it("executes full lifecycle Draft -> Submitted -> Approved -> Packed -> Dispatched -> Delivered with exact stock math", async () => {
    const prod = await makeProduct("LIFE-01", 20, 0, 1000);

    // Sales creates Draft
    const order = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 7 }],
      notes: "Lifecycle test",
      submitImmediately: false,
    });
    expect(order.status).toBe("Draft");
    expect(order.totalAmount).toBe(7000);

    // Sales submits
    const sub = await transitionOrder(apexSales, order._id.toHexString(), { action: "submit" });
    expect(sub.body.order.status).toBe("Submitted");
    let bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([20, 0]);

    // Admin approves -> reserves 7
    const app = await transitionOrder(apexAdmin, order._id.toHexString(), { action: "approve" }, { idempotencyKey: "life-approve-1" });
    expect(app.body.order.status).toBe("Approved");
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved, bal.available + bal.reserved]).toEqual([13, 7, 20]);

    // Warehouse packs -> no stock change
    const pack = await transitionOrder(apexWarehouse, order._id.toHexString(), { action: "pack" });
    expect(pack.body.order.status).toBe("Packed");
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([13, 7]);

    // Warehouse dispatches -> deducts reserved 7 (totalStock drops 20 -> 13)
    const disp = await transitionOrder(apexWarehouse, order._id.toHexString(), { action: "dispatch" }, { idempotencyKey: "life-dispatch-1" });
    expect(disp.body.order.status).toBe("Dispatched");
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved, bal.available + bal.reserved]).toEqual([13, 0, 13]);

    // Warehouse delivers -> no stock change
    const deliv = await transitionOrder(apexWarehouse, order._id.toHexString(), { action: "deliver" });
    expect(deliv.body.order.status).toBe("Delivered");
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([13, 0]);

    // Verify ledger has reserve + dispatch entries
    const detail = await getOrderDetail(apexAdmin, order._id.toHexString());
    const actions = detail.movements.map((m) => m.action).sort();
    expect(actions).toEqual(["ORDER_DISPATCH", "ORDER_RESERVE"]);
  });

  it("reserves nothing on Reject and releases reserved stock on Cancel (Approved & Packed)", async () => {
    const prod = await makeProduct("REJ-CAN-01", 15);

    // Reject path
    const ordRej = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 5 }],
      submitImmediately: true,
    });
    await transitionOrder(apexAdmin, ordRej._id.toHexString(), { action: "reject", note: "Out of credit" });
    let bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([15, 0]);

    // Cancel from Approved
    const ordApp = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 6 }],
      submitImmediately: true,
    });
    await transitionOrder(apexAdmin, ordApp._id.toHexString(), { action: "approve" });
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([9, 6]);

    await transitionOrder(apexAdmin, ordApp._id.toHexString(), { action: "cancel" });
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([15, 0]);

    // Cancel from Packed
    const ordPack = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 4 }],
      submitImmediately: true,
    });
    await transitionOrder(apexAdmin, ordPack._id.toHexString(), { action: "approve" });
    await transitionOrder(apexWarehouse, ordPack._id.toHexString(), { action: "pack" });
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([11, 4]);

    await transitionOrder(apexAdmin, ordPack._id.toHexString(), { action: "cancel" });
    bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([15, 0]);
  });

  it("rolls back ENTIRE transaction if one line item in a multi-product order is short", async () => {
    const prodOk = await makeProduct("ROLL-OK", 50);
    const prodShort = await makeProduct("ROLL-SHORT", 2);

    const ord = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [
        { productId: prodOk._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 10 },
        { productId: prodShort._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 5 },
      ],
      submitImmediately: true,
    });

    await expect(
      transitionOrder(apexAdmin, ord._id.toHexString(), { action: "approve" })
    ).rejects.toThrow(ConflictError);

    // First product MUST NOT be reserved (full atomicity!)
    const balOk = await getBalance(prodOk._id, wh1._id);
    const balShort = await getBalance(prodShort._id, wh1._id);
    expect([balOk.available, balOk.reserved]).toEqual([50, 0]);
    expect([balShort.available, balShort.reserved]).toEqual([2, 0]);

    const detail = await getOrderDetail(apexAdmin, ord._id.toHexString());
    expect(detail.order.status).toBe("Submitted");
    expect(detail.movements).toHaveLength(0);
  });

  it("handles concurrent approvals for the last units safely (exactly 1 succeeds, 1 gets 409)", async () => {
    const prod = await makeProduct("RACE-01", 10);

    const ord1 = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 6 }],
      submitImmediately: true,
    });
    const ord2 = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 6 }],
      submitImmediately: true,
    });

    const results = await Promise.allSettled([
      transitionOrder(apexAdmin, ord1._id.toHexString(), { action: "approve" }),
      transitionOrder(apexAdmin, ord2._id.toHexString(), { action: "approve" }),
    ]);

    const succeeded = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r) => r.status === "rejected");

    expect(succeeded).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(failed[0].reason).toBeInstanceOf(ConflictError);

    const bal = await getBalance(prod._id, wh1._id);
    expect(bal.available).toBe(4);
    expect(bal.reserved).toBe(6);
    expect(bal.available).toBeGreaterThanOrEqual(0);
  });

  it("protects against double-clicks and retries via Idempotency-Key (including payload mismatch)", async () => {
    const prod = await makeProduct("IDEM-01", 20);
    const ord = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 5 }],
      submitImmediately: true,
    });

    // Simultaneous duplicate request with SAME Idempotency-Key
    const [r1, r2] = await Promise.all([
      transitionOrder(apexAdmin, ord._id.toHexString(), { action: "approve", note: "ok" }, { idempotencyKey: "idem-race-key-01" }),
      transitionOrder(apexAdmin, ord._id.toHexString(), { action: "approve", note: "ok" }, { idempotencyKey: "idem-race-key-01" }),
    ]);
    expect(r1.body.order.status).toBe("Approved");
    expect(r2.body.order.status).toBe("Approved");
    expect([r1.body.replayed, r2.body.replayed].sort()).toEqual([false, true]);

    // Sequential retry returns cached response without double reserving
    const r3 = await transitionOrder(
      apexAdmin,
      ord._id.toHexString(),
      { action: "approve", note: "ok" },
      { idempotencyKey: "idem-race-key-01" }
    );
    expect(r3.body.replayed).toBe(true);

    const bal = await getBalance(prod._id, wh1._id);
    expect([bal.available, bal.reserved]).toEqual([15, 5]);

    // Same key with DIFFERENT payload -> 409 conflict
    await expect(
      transitionOrder(
        apexAdmin,
        ord._id.toHexString(),
        { action: "reject", note: "changed" },
        { idempotencyKey: "idem-race-key-01" }
      )
    ).rejects.toThrow(ConflictError);
  });

  it("enforces server-side RBAC and strict cross-tenant isolation on orders", async () => {
    const prod = await makeProduct("RBAC-ORD-01", 20);
    const ord = await createOrder(apexSales, {
      customerId: customerA._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 3 }],
      submitImmediately: true,
    });

    // Sales cannot approve/reject/cancel/pack/dispatch
    await expect(
      transitionOrder(apexSales, ord._id.toHexString(), { action: "approve" })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      transitionOrder(apexSales, ord._id.toHexString(), { action: "dispatch" })
    ).rejects.toThrow(ForbiddenError);

    // Warehouse cannot create orders or approve
    await expect(
      createOrder(apexWarehouse, {
        customerId: customerA._id.toHexString(),
        items: [{ productId: prod._id.toHexString(), warehouseId: wh1._id.toHexString(), quantity: 1 }],
      })
    ).rejects.toThrow(ForbiddenError);
    await expect(
      transitionOrder(apexWarehouse, ord._id.toHexString(), { action: "approve" })
    ).rejects.toThrow(ForbiddenError);

    // Cross-tenant read & transition return 404
    await expect(
      getOrderDetail(meridianAdmin, ord._id.toHexString())
    ).rejects.toThrow(NotFoundError);
    await expect(
      transitionOrder(meridianAdmin, ord._id.toHexString(), { action: "approve" })
    ).rejects.toThrow(NotFoundError);
  });
});
