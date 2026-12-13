/**
 * POST /api/gallery/verify-pin — PUBLIC (used by the QR gallery on the website and the app).
 * Body: { pinCode: "849201", slug?: "nk-studio-and-films", cursor?: photoId, take?: 1-200 }
 *
 * Returns event info, paymentStatus, the studio's planType (FREE → show ads), and photos.
 * While paymentStatus is PENDING (and the studio left "lock downloads" on), photos get a view URL but no download URL.
 */
import { z } from "zod";
import { ApiError, handle, json, parseBody, preflight } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { presignDownload, publicUrlFor, r2Configured } from "@/lib/server/r2";
import { clientIp, isRateLimited, rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  pinCode: z.string().regex(/^\d{6}$/, "PIN must be 6 digits"),
  slug: z.string().trim().toLowerCase().max(60).optional(),
  cursor: z.string().uuid().optional(),
  take: z.number().int().min(1).max(200).optional(),
});

export const OPTIONS = (req: Request) => preflight(req);

export const POST = handle(
  async (req: Request) => {
    // Slow down PIN guessing: 20 WRONG PINs per 10 minutes per IP. Correct PINs only count towards a
    // loose cap, so an open gallery can check for new (live-uploaded) photos every few seconds.
    const ip = clientIp(req);
    const guesses = isRateLimited(`pin:${ip}`, 20);
    if (guesses.limited) throw new ApiError(429, `Too many attempts. Try again in ${Math.ceil(guesses.retryAfterSec / 60)} min.`);
    const overall = rateLimit(`gallery:${ip}`, 600, 10 * 60_000);
    if (!overall.ok) throw new ApiError(429, `Too many requests. Try again in ${Math.ceil(overall.retryAfterSec / 60)} min.`);

    const { pinCode, slug, cursor, take = 100 } = await parseBody(req, schema);

    const event = await db.event.findUnique({
      where: { pinCode },
      include: { studio: { select: { studioName: true, slug: true, logoUrl: true, whatsappNumber: true, planType: true } } },
    });
    // Same answer for "no such PIN" and "PIN belongs to another studio"
    if (!event || (slug && event.studio.slug !== slug)) {
      rateLimit(`pin:${ip}`, 20, 10 * 60_000);
      throw new ApiError(404, "No event found for this PIN");
    }

    const downloadsLocked = event.lockDownloads && event.paymentStatus === "PENDING";
    const [photos, favoritesCount, photoCount] = await Promise.all([
      db.photo.findMany({
        where: { eventId: event.id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: take + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, fileName: true, r2Key: true, publicUrl: true, isFavorited: true, createdAt: true },
      }),
      db.photo.count({ where: { eventId: event.id, isFavorited: true } }),
      db.photo.count({ where: { eventId: event.id } }),
    ]);
    const page = photos.slice(0, take);
    const nextCursor = photos.length > take ? page[page.length - 1].id : null;

    const canSign = r2Configured();
    const items = await Promise.all(
      page.map(async (p) => ({
        id: p.id,
        fileName: p.fileName,
        isFavorited: p.isFavorited,
        viewUrl: canSign ? await presignDownload(p.r2Key, { expiresIn: 3600 }) : (p.publicUrl ?? publicUrlFor(p.r2Key)),
        downloadUrl:
          downloadsLocked || !canSign ? null : await presignDownload(p.r2Key, { attachment: true, fileName: p.fileName, expiresIn: 3600 }),
      })),
    );

    return json({
      event: {
        id: event.id,
        clientName: event.clientName,
        eventType: event.eventType,
        eventDate: event.eventDate.toISOString().slice(0, 10),
        venue: event.venue,
        autoWatermark: event.autoWatermark,
      },
      studio: {
        name: event.studio.studioName,
        slug: event.studio.slug,
        logoUrl: event.studio.logoUrl,
        whatsappNumber: event.studio.whatsappNumber,
      },
      paymentStatus: event.paymentStatus,
      downloadsLocked,
      planType: event.studio.planType,
      showAds: event.studio.planType === "FREE",
      photoCount,
      favoritesCount,
      photos: items,
      nextCursor,
    });
  },
  { cors: true },
);
