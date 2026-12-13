/**
 * Auth.js (NextAuth v5) — studio owner login with email + password.
 * Env: AUTH_SECRET (run `npx auth secret` or any 32+ char random string).
 */
import bcrypt from "bcryptjs";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import authConfig from "./auth.config";
import { db } from "@/lib/server/db";
import { rateLimit } from "@/lib/server/rate-limit";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

class TooManyAttempts extends CredentialsSignin {
  code = "too_many_attempts";
}

// A real bcrypt hash of a random string: comparing against it when the email doesn't exist
// keeps response times the same, so attackers can't discover which emails are registered.
const DUMMY_HASH = "$2b$12$ZQIehyuC8eCpkrBHGYA2MO/ZcHHNnlnSvlz86c.R.aUbe6HAb47Y6";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: { label: "Email" }, password: { label: "Password", type: "password" } },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;

        // 5 attempts per email per 15 minutes
        if (!rateLimit(`login:${email}`, 5, 15 * 60_000).ok) throw new TooManyAttempts();

        const studio = await db.studio.findUnique({ where: { ownerEmail: email } });
        const ok = await bcrypt.compare(password, studio?.passwordHash ?? DUMMY_HASH);
        if (!studio || !ok) return null;

        return {
          id: studio.id,
          email: studio.ownerEmail,
          name: studio.studioName,
          image: studio.logoUrl,
          studioId: studio.id,
          slug: studio.slug,
          planType: studio.planType,
        };
      },
    }),
  ],
});
