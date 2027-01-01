import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, ROLES } from "@/lib/authz";
import { stockAdjustmentSchema } from "@/lib/validation";
import { adjustStock } from "@/services/inventory";

export const POST = withApiHandler(async (req) => {
  const ctx = await requireRole([ROLES.ADMIN, ROLES.WAREHOUSE]);
  const body = await req.json();
  const input = stockAdjustmentSchema.parse(body);
  const result = await adjustStock(ctx, input);
  return jsonOk(result, 200);
});
