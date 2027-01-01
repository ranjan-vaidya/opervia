import { jsonOk, withApiHandler } from "@/lib/api";
import { requireRole, ROLES } from "@/lib/authz";
import { getAiUsageSummary } from "@/services/ai-tools";

export const GET = withApiHandler(async () => {
  const ctx = await requireRole([ROLES.ADMIN]);
  const summary = await getAiUsageSummary(ctx);
  return jsonOk(summary);
});
