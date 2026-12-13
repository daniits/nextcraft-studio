/**
 * POST /api/auth/register — public studio sign-up.
 * Creates the Studio (tenant) with a hashed password and a unique URL slug.
 * The browser then signs in with signIn("credentials", …).
 */
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ApiError, handle, json, normalizePkPhone, parseBody } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  studioName: z.string().trim().min(2, "Studio name is too short").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(200),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .max(128)
    .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use letters and numbers"),
  whatsappNumber: z.string().trim().max(20).optional(),
});

function slugify(name: string) {
  return (
    name
      .normalize("NFKD")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "studio"
  );
}

async function uniqueSlug(base: string) {
  const taken = new Set(
    (await db.studio.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((s) => s.slug),
  );
  if (!taken.has(base)) return base;
  for (let i = 2; i < 1000; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now().toString(36)}`;
}

export const POST = handle(async (req: Request) => {
  const body = await parseBody(req, schema);
  // Counted after validation, so typos in the form don't use up the allowance.
  if (!rateLimit(`register:${clientIp(req)}`, 5, 60 * 60_000).ok) {
    throw new ApiError(429, "Too many sign-ups from this network. Try again later.");
  }
  const passwordHash = await bcrypt.hash(body.password, 12);

  try {
    const studio = await db.studio.create({
      data: {
        ownerEmail: body.email,
        passwordHash,
        studioName: body.studioName,
        slug: await uniqueSlug(slugify(body.studioName)),
        whatsappNumber: body.whatsappNumber ? normalizePkPhone(body.whatsappNumber) : null,
      },
      select: { id: true, studioName: true, slug: true, planType: true, ownerEmail: true, createdAt: true },
    });
    return json({ studio }, { status: 201 });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const target = String(err.meta?.target ?? "");
      throw new ApiError(409, target.includes("slug") ? "Please try again" : "An account with this email already exists");
    }
    throw err;
  }
});
