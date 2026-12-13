/**
 * POST /api/photos/confirm — protected upload callback.
 * Body: { eventId, files: [{ key, fileName }] }
 *
 * Called by the browser after its direct-to-R2 uploads finish. For each key we:
 *   1. check it lives under this studio's/event's prefix (can't claim another tenant's file),
 *   2. HEAD the object in R2 to get its REAL size (never trust the browser's number),
 *   3. save the Photo row and add the bytes to Studio.storageUsedBytes — atomically.
 * Safe to call twice: keys already saved are skipped, so storage is never double-counted.
 */
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ApiError, handle, json, parseBody, requireUploader } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { eventPrefix, headObject, publicUrlFor, r2Configured } from "@/lib/server/r2";

const schema = z.object({
  eventId: z.string().uuid(),
  files: z
    .array(z.object({ key: z.string().min(10).max(500), fileName: z.string().trim().min(1).max(200) }))
    .min(1)
    .max(100),
});

export const POST = handle(async (req: Request) => {
  if (!r2Configured()) throw new ApiError(503, "Photo storage isn't configured yet");
  const { eventId, files } = await parseBody(req, schema);
  // Dashboard session, or the Android app's Live Upload token for this event
  const { studioId } = await requireUploader(req, eventId);

  const event = await db.event.findFirst({ where: { id: eventId, studioId }, select: { id: true } });
  if (!event) throw new ApiError(404, "Event not found");

  const prefix = eventPrefix(studioId, eventId);
  const foreign = files.filter((f) => !f.key.startsWith(prefix) || f.key.includes("..")).map((f) => f.key);
  if (foreign.length) throw new ApiError(403, "Some files don't belong to this event", { keys: foreign });

  const unique = [...new Map(files.map((f) => [f.key, f])).values()];
  const existing = new Set(
    (await db.photo.findMany({ where: { r2Key: { in: unique.map((f) => f.key) } }, select: { r2Key: true } })).map((p) => p.r2Key),
  );

  const saved: unknown[] = [];
  const skipped: string[] = [];
  const missing: string[] = [];

  // 8 at a time keeps R2 HEAD calls and DB transactions quick without flooding either.
  const todo = unique.filter((f) => {
    if (existing.has(f.key)) skipped.push(f.key);
    return !existing.has(f.key);
  });
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(
      todo.slice(i, i + 8).map(async (f) => {
        const head = await headObject(f.key);
        if (!head) {
          missing.push(f.key);
          return;
        }
        try {
          const [photo] = await db.$transaction([
            db.photo.create({
              data: {
                eventId,
                studioId,
                fileName: f.fileName,
                r2Key: f.key,
                publicUrl: publicUrlFor(f.key),
                fileSizeBytes: BigInt(head.size),
              },
              select: { id: true, fileName: true, r2Key: true, fileSizeBytes: true, createdAt: true },
            }),
            db.studio.update({ where: { id: studioId }, data: { storageUsedBytes: { increment: BigInt(head.size) } } }),
          ]);
          saved.push(photo);
        } catch (err) {
          // A parallel confirm already saved this key
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") skipped.push(f.key);
          else throw err;
        }
      }),
    );
  }

  const studio = await db.studio.findUniqueOrThrow({ where: { id: studioId }, select: { storageUsedBytes: true } });
  return json({ saved, skipped, missing, storageUsedBytes: studio.storageUsedBytes }, { status: saved.length ? 201 : 200 });
});
