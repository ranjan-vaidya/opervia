import { jsonOk, withApiHandler } from "@/lib/api";
import { requireSession } from "@/lib/authz";
import { getOrderDetail } from "@/services/orders";

export const GET = withApiHandler(async (_req, context) => {
  const ctx = await requireSession();
  const { id } = await context.params;
  const data = await getOrderDetail(ctx, id);
  return jsonOk(data);
});
