import { jsonOk, withApiHandler } from "@/lib/api";
import { requireSession } from "@/lib/authz";
import { stockMovementQuerySchema } from "@/lib/validation";
import { listStockMovements } from "@/services/inventory";

export const GET = withApiHandler(async (req) => {
  const ctx = await requireSession();
  const url = new URL(req.url);
  const query = stockMovementQuerySchema.parse({
    page: url.searchParams.get("page") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
    productId: url.searchParams.get("productId") ?? undefined,
    warehouseId: url.searchParams.get("warehouseId") ?? undefined,
    action: url.searchParams.get("action") ?? undefined,
  });

  const data = await listStockMovements(ctx, query);
  return jsonOk(data);
});
