import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ForbiddenError } from "@/lib/errors";
import { seedDatabase } from "@/lib/seed-data";
import {
  getAiUsageSummary,
  logAiUsage,
  parseAmountThreshold,
  routeAssistantQuestion,
} from "@/services/ai-tools";
import { getTestUserContext, startTestReplicaSet } from "./helpers/test-db";

let env;
let apexAdmin;
let apexSales;
let apexWarehouse;
let meridianAdmin;

beforeAll(async () => {
  env = await startTestReplicaSet("opervia_ai_test");
  await seedDatabase(env.db, {
    productsPerCompany: 20,
    customersPerCompany: 8,
    ordersPerCompany: 60,
  });
  apexAdmin = await getTestUserContext(env.db, "admin@apexretail.demo");
  apexSales = await getTestUserContext(env.db, "sales@apexretail.demo");
  apexWarehouse = await getTestUserContext(env.db, "warehouse@apexretail.demo");
  meridianAdmin = await getTestUserContext(env.db, "admin@meridiangoods.demo");
});

afterAll(async () => {
  if (env) await env.stop();
});

describe("AI assistant deterministic routing, RBAC & tenancy", () => {
  it("parses amount thresholds cleanly from natural language", () => {
    expect(parseAmountThreshold("Show pending orders above 50,000")).toBe(50000);
    expect(parseAmountThreshold("orders over 50k")).toBe(50000);
    expect(parseAmountThreshold("pending orders above 1.5 lakh")).toBe(150000);
    expect(parseAmountThreshold("Which products will run out first?")).toBeNull();
  });

  it("grounds low-stock questions strictly in the caller company", async () => {
    const res = await routeAssistantQuestion(
      apexAdmin,
      "Which products will run out first?"
    );
    expect(res.denied).toBe(false);
    expect(res.toolsUsed).toContain("low_stock_risk");
    const rows = res.results[0].rows;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.sku.startsWith("APX-"))).toBe(true);

    const meridianRes = await routeAssistantQuestion(
      meridianAdmin,
      "Which products will run out first?"
    );
    expect(meridianRes.results[0].rows.every((r) => r.sku.startsWith("MRD-"))).toBe(true);
  });

  it("answers pending orders above threshold strictly for the caller company", async () => {
    const res = await routeAssistantQuestion(
      apexSales,
      "Show pending orders above 10,000"
    );
    expect(res.denied).toBe(false);
    expect(res.toolsUsed).toContain("pending_orders_above");
    const payload = res.results[0];
    expect(payload.threshold).toBe(10000);
    expect(payload.rows.every((o) => o.orderNumber.startsWith("APX-"))).toBe(true);
    expect(payload.rows.every((o) => o.totalAmount >= 10000)).toBe(true);
  });

  it("blocks Warehouse from financial queries and allows fulfillment/stock queries without revenue", async () => {
    const denied = await routeAssistantQuestion(
      apexWarehouse,
      "Show pending orders above 50,000"
    );
    expect(denied.denied).toBe(true);

    const allowed = await routeAssistantQuestion(
      apexWarehouse,
      "Which orders are ready to pack or dispatch?"
    );
    expect(allowed.denied).toBe(false);
    expect(allowed.toolsUsed).toContain("fulfillment_queue");
    const rows = allowed.results[0].rows;
    expect(rows.every((r) => r.totalAmount === undefined)).toBe(true);
  });

  it("logs token usage and restricts usage logs to Admin within same company", async () => {
    await logAiUsage({
      ctx: apexAdmin,
      model: "meta-llama/llama-3.3-70b-instruct:free",
      promptSummary: "Which products will run out first?",
      toolsUsed: ["low_stock_risk"],
      promptTokens: 120,
      completionTokens: 80,
      totalTokens: 200,
      usageAvailable: true,
      status: "ok",
      latencyMs: 650,
    });

    await expect(getAiUsageSummary(apexSales)).rejects.toThrow(ForbiddenError);
    await expect(getAiUsageSummary(apexWarehouse)).rejects.toThrow(ForbiddenError);

    const apexSummary = await getAiUsageSummary(apexAdmin);
    expect(apexSummary.totals.totalRequests).toBe(1);
    expect(apexSummary.totals.totalTokens).toBe(200);

    const meridianSummary = await getAiUsageSummary(meridianAdmin);
    expect(meridianSummary.totals.totalRequests).toBe(0);
  });
});
