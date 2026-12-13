/**
 * POST /api/upload/presigned — protected.
 * Body: { eventId, files: [{ fileName, contentType, size }] }   (max 100 files per call)
 *
 * Returns one presigned PUT URL per file. The browser uploads straight to Cloudflare R2
 * (no Next.js body-size limit), then calls POST /api/photos/confirm with the keys.
 */
import { z } from "zod";
import { ApiError, PLAN_LIMIT_BYTES, handle, json, parseBody, requireUploader } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { photoKey, presignUpload, r2Configured } from "@/lib/server/r2";

const MAX_FILE_BYTES = 200 * 1024 * 1024; // 200 MB — fits camera RAW files
const RAW_EXT = new Set(["cr2", "cr3", "nef", "arw", "dng", "raf", "orf", "rw2", "heic", "heif"]);
const EXPIRES_IN = 15 * 60;

const schema = z.object({
  eventId: z.string().uuid(),
  files: z
    .array(
      z.object({
        fileName: z.string().trim().min(1).max(200),
        contentType: z.string().trim().max(100).default(""),
        size: z.number().int().positive().max(MAX_FILE_BYTES, "File is larger than 200 MB"),
      }),
    )
    .min(1)
    .max(100),
});

function resolveContentType(fileName: string, contentType: string) {
  if (contentType.startsWith("image/")) return contentType;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (RAW_EXT.has(ext)) return "application/octet-stream";
  return null; // not a photo
}

export const POST = handle(async (req: Request) => {
  if (!r2Configured()) throw new ApiError(503, "Photo storage isn't configured yet");
  const { eventId, files } = await parseBody(req, schema);
  // Dashboard session, or the Android app's Live Upload token for this event
  const { studioId } = await requireUploader(req, eventId);

  const [event, studio] = await Promise.all([
    db.event.findFirst({ where: { id: eventId, studioId }, select: { id: true } }),
    db.studio.findUniqueOrThrow({ where: { id: studioId }, select: { planType: true, storageUsedBytes: true } }),
  ]);
  if (!event) throw new ApiError(404, "Event not found");

  const rejected = files.filter((f) => !resolveContentType(f.fileName, f.contentType)).map((f) => f.fileName);
  if (rejected.length) throw new ApiError(415, "Only photos and camera RAW files can be uploaded", { rejected });

  const incoming = files.reduce((sum, f) => sum + BigInt(f.size), BigInt(0));
  const limit = PLAN_LIMIT_BYTES[studio.planType];
  if (studio.storageUsedBytes + incoming > limit) {
    throw new ApiError(413, "Storage limit reached for your plan — upgrade to upload more", {
      usedBytes: studio.storageUsedBytes,
      limitBytes: limit,
      requestedBytes: incoming,
    });
  }

  const uploads = await Promise.all(
    files.map(async (f) => {
      const contentType = resolveContentType(f.fileName, f.contentType)!;
      const key = photoKey(studioId, eventId, f.fileName);
      return {
        fileName: f.fileName,
        key,
        uploadUrl: await presignUpload(key, contentType, f.size, EXPIRES_IN),
        method: "PUT" as const,
        // The browser must send exactly these headers (Content-Length is set automatically).
        headers: { "Content-Type": contentType },
        expiresIn: EXPIRES_IN,
      };
    }),
  );

  return json({ uploads });
});
