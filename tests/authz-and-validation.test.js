import { describe, expect, it, vi } from "vitest";
import { ObjectId } from "mongodb";

vi.mock("@/auth", () => ({
  auth: vi.fn(),
}));

import {
  assertRole,
  buildSessionContext,
  ROLES,
  tenantFilter,
} from "@/lib/authz";
import {
  BadRequestError,
  ForbiddenError,
  UnauthorizedError,
} from "@/lib/errors";
import { serializeDoc, toObjectId } from "@/lib/serialize";
import { loginSchema, paginationSchema } from "@/lib/validation";

describe("authz & tenant isolation helpers", () => {
  const companyA = new ObjectId();
  const companyB = new ObjectId();
  const userId = new ObjectId();

  const makeSession = (role = ROLES.ADMIN, companyId = companyA) => ({
    user: {
      id: userId.toHexString(),
      companyId: companyId.toHexString(),
      companyName: "Apex Retail Supply",
      name: "Test User",
      email: "admin@apexretail.demo",
      role,
    },
  });

  it("rejects unauthenticated or incomplete sessions with 401", () => {
    expect(() => buildSessionContext(null)).toThrow(UnauthorizedError);
    expect(() => buildSessionContext({ user: {} })).toThrow(UnauthorizedError);
    expect(() =>
      buildSessionContext({ user: { id: userId.toHexString(), role: ROLES.ADMIN } })
    ).toThrow(UnauthorizedError);
  });

  it("converts session IDs into ObjectId instances", () => {
    const ctx = buildSessionContext(makeSession());
    expect(ctx.userId).toBeInstanceOf(ObjectId);
    expect(ctx.companyId).toBeInstanceOf(ObjectId);
    expect(ctx.companyId.equals(companyA)).toBe(true);
    expect(ctx.role).toBe(ROLES.ADMIN);
  });

  it("enforces role permissions server-side", () => {
    const salesCtx = buildSessionContext(makeSession(ROLES.SALES));
    expect(() => assertRole(salesCtx, [ROLES.ADMIN])).toThrow(ForbiddenError);
    expect(() => assertRole(salesCtx, [ROLES.ADMIN, ROLES.SALES])).not.toThrow();

    const warehouseCtx = buildSessionContext(makeSession(ROLES.WAREHOUSE));
    expect(() => assertRole(warehouseCtx, [ROLES.ADMIN])).toThrow(ForbiddenError);
    expect(() =>
      assertRole(warehouseCtx, [ROLES.ADMIN, ROLES.WAREHOUSE])
    ).not.toThrow();
  });

  it("prevents caller-supplied companyId from overriding session tenant scope", () => {
    const ctx = buildSessionContext(makeSession(ROLES.ADMIN, companyA));
    const filter = tenantFilter(ctx, {
      status: "Submitted",
      companyId: companyB, // spoof attempt
    });
    expect(filter.companyId.equals(companyA)).toBe(true);
    expect(filter.status).toBe("Submitted");
  });
});

describe("serialization & validation helpers", () => {
  it("validates ObjectIds strictly", () => {
    const valid = new ObjectId().toHexString();
    expect(toObjectId(valid).toHexString()).toBe(valid);
    expect(() => toObjectId("not-an-id")).toThrow(BadRequestError);
    expect(() => toObjectId("123456789012")).toThrow(BadRequestError);
  });

  it("serializes ObjectId and Date values and strips passwordHash", () => {
    const id = new ObjectId();
    const now = new Date("2027-01-01T10:00:00.000Z");
    const serialized = serializeDoc({
      _id: id,
      passwordHash: "secret-hash",
      createdAt: now,
      nested: [{ ref: id }],
    });

    expect(serialized._id).toBe(id.toHexString());
    expect(serialized.createdAt).toBe(now.toISOString());
    expect(serialized.nested[0].ref).toBe(id.toHexString());
    expect(serialized).not.toHaveProperty("passwordHash");
  });

  it("validates login and pagination schemas", () => {
    const parsedLogin = loginSchema.parse({
      email: "  ADMIN@ApexRetail.demo ",
      password: "password123",
    });
    expect(parsedLogin.email).toBe("admin@apexretail.demo");

    const parsedPage = paginationSchema.parse({ page: "2", limit: "25" });
    expect(parsedPage.page).toBe(2);
    expect(parsedPage.limit).toBe(25);
    expect(() => paginationSchema.parse({ page: 1, limit: 500 })).toThrow();
  });
});
