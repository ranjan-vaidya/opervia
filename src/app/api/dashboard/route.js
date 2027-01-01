import { jsonOk, withApiHandler } from "@/lib/api";
import { requireSession } from "@/lib/authz";
import { getDashboardData } from "@/services/dashboard";

export const GET = withApiHandler(async () => {
  const ctx = await requireSession();
  const data = await getDashboardData(ctx);
  return jsonOk(data);
});
