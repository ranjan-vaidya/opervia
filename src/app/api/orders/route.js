import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, requireSession, ROLES } from "@/lib/authz";
import { createOrderSchema, orderQuerySchema } from "@/lib/validation";
import { createOrder, listOrders } from "@/services/orders";

export const GET = withApiHandler(async (req) => {
  const ctx = await requireSession();
  const url = new URL(req.url);
  const query = orderQuerySchema.parse({
    page: url.searchParams.get("page") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
    search: url.searchParams.get("search") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    customerId: url.searchParams.get("customerId") ?? undefined,
  });

  const data = await listOrders(ctx, query);
  return jsonOk(data);
});

export const POST = withApiHandler(async (req) => {
  const ctx = await requireRole([ROLES.ADMIN, ROLES.SALES]);
  const body = await req.json();
  const input = createOrderSchema.parse(body);
  const order = await createOrder(ctx, input);
  return jsonOk({ order }, 201);
});
