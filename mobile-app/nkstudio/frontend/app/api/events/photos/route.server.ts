/**
 * GET /api/events/photos?eventId=<uuid>&cursor=<photoId>&favorites=1 — protected.
 * An event's uploaded photos for the admin Event Gallery (thumbnails via short-lived signed URLs).
 */
import { z } from "zod";
import { ApiError, handle, json, requireStudio } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { presignDownload, r2Configured } from "@/lib/server/r2";

const PAGE = 60;

export const GET = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const params = new URL(req.url).searchParams;
  const eventId = params.get("eventId") ?? "";
  const cursor = params.get("cursor");
  const favoritesOnly = params.get("favorites") === "1";
  if (!z.string().uuid().safeParse(eventId).success) throw new ApiError(400, "A valid eventId is required");
  if (cursor && !z.string().uuid().safeParse(cursor).success) throw new ApiError(400, "Invalid cursor");

  const event = await db.event.findFirst({ where: { id: eventId, studioId }, select: { id: true } });
  if (!event) throw new ApiError(404, "Event not found");

  const where = { eventId, ...(favoritesOnly ? { isFavorited: true } : {}) };
  const [rows, total, favorites] = await Promise.all([
    db.photo.findMany({
      where,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: PAGE + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, fileName: true, r2Key: true, isFavorited: true, favoritedAt: true, fileSizeBytes: true, createdAt: true },
    }),
    db.photo.count({ where: { eventId } }),
    db.photo.count({ where: { eventId, isFavorited: true } }),
  ]);
  const page = rows.slice(0, PAGE);
  const canSign = r2Configured();

  return json({
    total,
    favorites,
    nextCursor: rows.length > PAGE ? page[page.length - 1].id : null,
    photos: await Promise.all(
      page.map(async (p) => ({
        id: p.id,
        fileName: p.fileName,
        isFavorited: p.isFavorited,
        favoritedAt: p.favoritedAt,
        fileSizeBytes: Number(p.fileSizeBytes),
        createdAt: p.createdAt,
        thumbUrl: canSign ? await presignDownload(p.r2Key, { expiresIn: 3600 }) : null,
        downloadUrl: canSign ? await presignDownload(p.r2Key, { attachment: true, fileName: p.fileName, expiresIn: 3600 }) : null,
      })),
    ),
  });
});
