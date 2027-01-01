import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, requireSession, ROLES } from "@/lib/authz";
import { createCustomerSchema } from "@/lib/validation";
import { createCustomer, listCustomers } from "@/services/customers";

export const GET = withApiHandler(async (req) => {
  const ctx = await requireSession();
  const url = new URL(req.url);
  const search = url.searchParams.get("search") || "";
  const customers = await listCustomers(ctx, { search });
  return jsonOk({ customers });
});

export const POST = withApiHandler(async (req) => {
  const ctx = await requireRole([ROLES.ADMIN, ROLES.SALES]);
  const body = await req.json();
  const input = createCustomerSchema.parse(body);
  const customer = await createCustomer(ctx, input);
  return jsonOk({ customer }, 201);
});
