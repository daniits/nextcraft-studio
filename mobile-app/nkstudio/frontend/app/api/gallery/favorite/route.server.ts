/**
 * PATCH /api/gallery/favorite — PUBLIC (live QR gallery album selection).
 * Body: { pinCode: "849201", photoId: "<uuid>", isFavorited?: boolean }
 * Omit isFavorited to toggle. The PIN must match the photo's event, so a guest can only
 * change photos in the gallery they unlocked.
 */
import { z } from "zod";
import { ApiError, handle, json, parseBody, preflight } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  pinCode: z.string().regex(/^\d{6}$/),
  photoId: z.string().uuid(),
  isFavorited: z.boolean().optional(),
});

export const OPTIONS = (req: Request) => preflight(req);

export const PATCH = handle(
  async (req: Request) => {
    if (!rateLimit(`fav:${clientIp(req)}`, 240, 60_000).ok) throw new ApiError(429, "Slow down a little");
    const { pinCode, photoId, isFavorited } = await parseBody(req, schema);

    const photo = await db.photo.findFirst({
      where: { id: photoId, event: { pinCode } },
      select: { id: true, isFavorited: true },
    });
    if (!photo) throw new ApiError(404, "Photo not found in this gallery");

    const next = isFavorited ?? !photo.isFavorited;
    const updated = await db.photo.update({
      where: { id: photo.id },
      data: { isFavorited: next, favoritedAt: next ? new Date() : null },
      select: { id: true, isFavorited: true, favoritedAt: true },
    });
    return json({ photoId: updated.id, isFavorited: updated.isFavorited, favoritedAt: updated.favoritedAt });
  },
  { cors: true },
);
