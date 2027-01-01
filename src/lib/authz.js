import { auth } from "@/auth";
import { ForbiddenError, UnauthorizedError } from "./errors.js";
import { toObjectId } from "./serialize.js";
import { ROLES } from "./validation.js";

export { ROLES };

/**
 * Normalizes a NextAuth session into a strict server-side tenant/actor context.
 * @param {any} session
 * @returns {{ userId: import("mongodb").ObjectId, companyId: import("mongodb").ObjectId, role: string, name: string, email: string, companyName: string }}
 */
export function buildSessionContext(session) {
  const user = session?.user;
  if (!user?.id || !user?.companyId || !user?.role) {
    throw new UnauthorizedError("Authentication required");
  }

  return {
    userId: toObjectId(user.id, "userId"),
    companyId: toObjectId(user.companyId, "companyId"),
    role: user.role,
    name: user.name || "",
    email: user.email || "",
    companyName: user.companyName || "",
  };
}

/**
 * Ensures the caller is authenticated and returns their server-derived tenant context.
 * Never trusts companyId from request payloads or query strings.
 */
export async function requireSession() {
  const session = await auth();
  return buildSessionContext(session);
}

/**
 * Pure helper enforcing role membership against an authenticated context.
 * @param {{ role: string }} ctx
 * @param {string[]} allowedRoles
 */
export function assertRole(ctx, allowedRoles) {
  if (!ctx?.role || !allowedRoles.includes(ctx.role)) {
    throw new ForbiddenError(
      `This action requires one of the following roles: ${allowedRoles.join(", ")}`
    );
  }
}

/**
 * Ensures the caller is authenticated AND holds one of the allowed roles.
 * @param {string[]} allowedRoles
 */
export async function requireRole(allowedRoles) {
  const ctx = await requireSession();
  assertRole(ctx, allowedRoles);
  return ctx;
}

/**
 * Returns a MongoDB filter strictly scoped to the caller's companyId.
 * Always spreads caller's companyId last so extra filters can never override it.
 * @param {{ companyId: import("mongodb").ObjectId }} ctx
 * @param {Record<string, unknown>} [extra={}]
 */
export function tenantFilter(ctx, extra = {}) {
  if (!ctx?.companyId) {
    throw new UnauthorizedError("Missing tenant scope");
  }
  return {
    ...extra,
    companyId: ctx.companyId,
  };
}
