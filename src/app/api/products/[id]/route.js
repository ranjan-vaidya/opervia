import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, requireSession, ROLES } from "@/lib/authz";
import { updateProductSchema } from "@/lib/validation";
import { getProductDetail, updateProduct } from "@/services/inventory";

export const GET = withApiHandler(async (_req, context) => {
  const ctx = await requireSession();
  const { id } = await context.params;
  const data = await getProductDetail(ctx, id);
  return jsonOk(data);
});

export const PATCH = withApiHandler(async (req, context) => {
  const ctx = await requireRole([ROLES.ADMIN]);
  const { id } = await context.params;
  const body = await req.json();
  const input = updateProductSchema.parse(body);
  const product = await updateProduct(ctx, id, input);
  return jsonOk({ product });
});
