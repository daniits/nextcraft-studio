/**
 * Auth.js base config — no database imports, so the proxy can use it cheaply.
 * The Credentials provider (needs Prisma + bcrypt) is added in auth.ts.
 */
import type { NextAuthConfig } from "next-auth";

export default {
  trustHost: true,
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/admin/login" },
  providers: [],
  callbacks: {
    // Copy the tenant fields into the token once at sign-in…
    jwt({ token, user }) {
      if (user) {
        token.studioId = user.studioId;
        token.slug = user.slug;
        token.planType = user.planType;
      }
      return token;
    },
    // …and expose them on session.user for every request.
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.studioId = (token.studioId as string) ?? "";
        session.user.slug = (token.slug as string) ?? "";
        session.user.planType = (token.planType as string) ?? "FREE";
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
