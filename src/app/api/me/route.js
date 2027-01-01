import { jsonOk, withApiHandler } from "@/lib/api";
import { requireSession } from "@/lib/authz";

export const GET = withApiHandler(async () => {
  const ctx = await requireSession();
  return jsonOk({
    user: {
      id: ctx.userId,
      name: ctx.name,
      email: ctx.email,
      role: ctx.role,
      companyId: ctx.companyId,
      companyName: ctx.companyName,
    },
  });
});
