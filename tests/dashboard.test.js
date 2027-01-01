import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDatabase } from "@/lib/seed-data";
import { getDashboardData } from "@/services/dashboard";
import { createCustomer } from "@/services/customers";
import { createProduct, listWarehouses } from "@/services/inventory";
import { createOrder, transitionOrder } from "@/services/orders";
import { getTestUserContext, startTestReplicaSet } from "./helpers/test-db";

let env;
let apexAdmin;
let apexSales;
let meridianAdmin;

beforeAll(async () => {
  env = await startTestReplicaSet("opervia_dash_test");
  await seedDatabase(env.db, {
    productsPerCompany: 12,
    customersPerCompany: 6,
    ordersPerCompany: 30,
  });
  apexAdmin = await getTestUserContext(env.db, "admin@apexretail.demo");
  apexSales = await getTestUserContext(env.db, "sales@apexretail.demo");
  meridianAdmin = await getTestUserContext(env.db, "admin@meridiangoods.demo");
});

afterAll(async () => {
  if (env) await env.stop();
});

describe("suite dashboard aggregations", () => {
  it("isolates KPIs, warehouse totals, and low-stock items strictly per tenant", async () => {
    const [apexDash, meridianDash] = await Promise.all([
      getDashboardData(apexAdmin),
      getDashboardData(meridianAdmin),
    ]);

    expect(apexDash.kpis.totalOrders).toBe(30);
    expect(meridianDash.kpis.totalOrders).toBe(30);
    expect(apexDash.warehouseSummary.map((w) => w.code)).toEqual(["BLR-01", "MUM-01"]);
    expect(meridianDash.warehouseSummary.map((w) => w.code)).toEqual(["DEL-01", "PUN-01"]);
    expect(apexDash.topProducts.length).toBeGreaterThan(0);
    expect(apexDash.recentOrders.every((o) => o.orderNumber.startsWith("APX-"))).toBe(true);
    expect(meridianDash.recentOrders.every((o) => o.orderNumber.startsWith("MRD-"))).toBe(true);
  });

  it("updates live reserved units immediately after approving an order", async () => {
    const before = await getDashboardData(apexAdmin);
    const wh = (await listWarehouses(apexAdmin))[0];
    const prod = await createProduct(apexAdmin, {
      sku: "DASH-LIVE-01",
      name: "Live Dashboard SKU",
      category: "Beverages",
      price: 2000,
      reorderLevel: 5,
      initialStock: [{ warehouseId: wh._id.toHexString(), available: 20 }],
    });
    const cust = await createCustomer(apexSales, {
      name: "Dash Retail Store",
      contactName: "Test Buyer",
      email: "buyer@dash.retail",
      phone: "+91-9000011111",
      city: "Mumbai",
      address: "1 Main St, Mumbai",
    });

    const ord = await createOrder(apexSales, {
      customerId: cust._id.toHexString(),
      items: [{ productId: prod._id.toHexString(), warehouseId: wh._id.toHexString(), quantity: 4 }],
      submitImmediately: true,
    });
    await transitionOrder(apexAdmin, ord._id.toHexString(), { action: "approve" });

    const after = await getDashboardData(apexAdmin);
    expect(after.kpis.totalReservedUnits).toBe(before.kpis.totalReservedUnits + 4);
    expect(after.kpis.totalAvailableUnits).toBe(before.kpis.totalAvailableUnits + 16);
    expect(after.kpis.totalOrderValue).toBe(before.kpis.totalOrderValue + 8000);
  });
});
