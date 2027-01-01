import NextAuth from "next-auth";
import { authConfig } from "./auth.config.js";

const { auth } = NextAuth(authConfig);

/**
 * UX-only route redirect guard (Next.js 16 proxy convention).
 * Real security enforcement happens in every server loader, Action, and Route Handler
 * via requireSession() / requireRole().
 */
export default auth;

export const config = {
  matcher: ["/suite/:path*", "/inventory/:path*", "/orders/:path*", "/assistant/:path*", "/login"],
};
