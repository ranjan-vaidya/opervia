import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { authConfig } from "./auth.config.js";
import { getCollection } from "./lib/db.js";
import { COLLECTIONS } from "./lib/collections.js";
import { loginSchema } from "./lib/validation.js";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) {
          return null;
        }

        const { email, password } = parsed.data;
        const usersCol = await getCollection(COLLECTIONS.USERS);
        const user = await usersCol.findOne({ email, isActive: true });
        if (!user || !user.passwordHash) {
          return null;
        }

        const passwordValid = await bcrypt.compare(password, user.passwordHash);
        if (!passwordValid) {
          return null;
        }

        const companiesCol = await getCollection(COLLECTIONS.COMPANIES);
        const company = await companiesCol.findOne({ _id: user.companyId });
        if (!company) {
          return null;
        }

        return {
          id: user._id.toHexString(),
          name: user.name,
          email: user.email,
          role: user.role,
          companyId: user.companyId.toHexString(),
          companyName: company.name,
        };
      },
    }),
  ],
});
