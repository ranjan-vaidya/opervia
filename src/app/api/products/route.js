import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, requireSession, ROLES } from "@/lib/authz";
import { createProductSchema, productQuerySchema } from "@/lib/validation";
import { createProduct, listInventory } from "@/services/inventory";

export const GET = withApiHandler(async (req) => {
  const ctx = await requireSession();
  const url = new URL(req.url);
  const query = productQuerySchema.parse({
    page: url.searchParams.get("page") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    warehouseId: url.searchParams.get("warehouseId") ?? undefined,
    lowStock: url.searchParams.get("lowStock") ?? undefined,
  });

  const data = await listInventory(ctx, query);
  return jsonOk(data);
});

export const POST = withApiHandler(async (req) => {
  const ctx = await requireRole([ROLES.ADMIN]);
  const body = await req.json();
  const input = createProductSchema.parse(body);
  const product = await createProduct(ctx, input);
  return jsonOk({ product }, 201);
});
