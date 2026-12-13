/**
 * POST /api/gallery/sync — PUBLIC (website + app gallery). Body: { pinCode, full?: boolean }
 *
 * Lets an open gallery stay live without re-downloading everything:
 *   → { version, photoCount }            cheap check, polled every few seconds
 *   → { version, photoCount, ids }       with full=true: every photo id in gallery order, so the
 *                                        gallery can add new photos and drop deleted ones.
 * `version` changes whenever a photo is added or deleted.
 */
import { z } from "zod";
import { ApiError, handle, json, parseBody, preflight } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { clientIp, isRateLimited, rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  pinCode: z.string().regex(/^\d{6}$/, "PIN must be 6 digits"),
  full: z.boolean().optional(),
});

export const OPTIONS = (req: Request) => preflight(req);

export const POST = handle(
  async (req: Request) => {
    // Same protection as verify-pin: wrong PINs are counted strictly, correct ones loosely
    const ip = clientIp(req);
    if (isRateLimited(`pin:${ip}`, 20).limited) throw new ApiError(429, "Too many attempts. Try again later.");
    if (!rateLimit(`gallery:${ip}`, 600, 10 * 60_000).ok) throw new ApiError(429, "Too many requests. Try again later.");

    const { pinCode, full } = await parseBody(req, schema);
    const event = await db.event.findUnique({ where: { pinCode }, select: { id: true } });
    if (!event) {
      rateLimit(`pin:${ip}`, 20, 10 * 60_000);
      throw new ApiError(404, "No event found for this PIN");
    }

    const [photoCount, latest, ids] = await Promise.all([
      db.photo.count({ where: { eventId: event.id } }),
      db.photo.findFirst({ where: { eventId: event.id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true } }),
      full
        ? db.photo.findMany({ where: { eventId: event.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true }, take: 5000 })
        : Promise.resolve(null),
    ]);

    return json({
      version: `${photoCount}:${latest?.id ?? ""}`,
      photoCount,
      ...(ids ? { ids: ids.map((p) => p.id) } : {}),
    });
  },
  { cors: true },
);
