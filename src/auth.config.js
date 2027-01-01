/**
 * Edge-safe NextAuth v5 configuration.
 * IMPORTANT: Do NOT import mongodb, bcryptjs, or Node-only modules here.
 * The full Credentials provider lives in src/auth.js (Node.js runtime).
 */
const PROTECTED_PREFIXES = ["/suite", "/inventory", "/orders", "/assistant"];

export const authConfig = {
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24, // 24 hours
  },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.userId = user.id;
        token.companyId = user.companyId;
        token.companyName = user.companyName;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session?.user) {
        session.user.id = token.userId;
        session.user.companyId = token.companyId;
        session.user.companyName = token.companyName;
        session.user.role = token.role;
      }
      return session;
    },
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = Boolean(auth?.user?.id && auth?.user?.companyId);
      const { pathname } = nextUrl;

      const isProtected = PROTECTED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
      );

      if (isProtected && !isLoggedIn) {
        return false; // Redirects to /login
      }

      if (pathname === "/login" && isLoggedIn) {
        return Response.redirect(new URL("/suite", nextUrl));
      }

      return true;
    },
  },
};
