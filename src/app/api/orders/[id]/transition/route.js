import { jsonOk, withApiHandler } from "@/lib/api";
import { requireSession } from "@/lib/authz";
import {
  idempotencyKeySchema,
  orderTransitionSchema,
} from "@/lib/validation";
import { transitionOrder } from "@/services/orders";

export const POST = withApiHandler(async (req, context) => {
  const ctx = await requireSession();
  const { id } = await context.params;
  const body = await req.json();
  const input = orderTransitionSchema.parse(body);

  const rawKey = req.headers.get("idempotency-key") || "";
  const idempotencyKey = rawKey ? idempotencyKeySchema.parse(rawKey) : "";

  const result = await transitionOrder(ctx, id, input, { idempotencyKey });
  return jsonOk(result.body, result.status, {
    ...(result.body.replayed ? { "X-Idempotency-Replayed": "true" } : {}),
  });
});
