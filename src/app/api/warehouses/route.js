import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, requireSession, ROLES } from "@/lib/authz";
import { createWarehouseSchema } from "@/lib/validation";
import { createWarehouse, listWarehouses } from "@/services/inventory";

export const GET = withApiHandler(async () => {
  const ctx = await requireSession();
  const warehouses = await listWarehouses(ctx);
  return jsonOk({ warehouses });
});

export const POST = withApiHandler(async (req) => {
  const ctx = await requireRole([ROLES.ADMIN]);
  const body = await req.json();
  const input = createWarehouseSchema.parse(body);
  const warehouse = await createWarehouse(ctx, input);
  return jsonOk({ warehouse }, 201);
});
