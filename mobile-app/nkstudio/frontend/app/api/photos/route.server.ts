/**
 * DELETE /api/photos?id=<uuid> — protected.
 * Removes one photo from R2 and the database and gives the storage back to the studio.
 */
import { z } from "zod";
import { ApiError, handle, json, requireStudio } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { deleteObject, r2Configured } from "@/lib/server/r2";

export const DELETE = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(400, "A valid photo id is required");

  const photo = await db.photo.findFirst({ where: { id, studioId }, select: { id: true, r2Key: true, fileSizeBytes: true } });
  if (!photo) throw new ApiError(404, "Photo not found");

  if (r2Configured()) await deleteObject(photo.r2Key);
  await db.$transaction([
    db.photo.delete({ where: { id } }),
    db.studio.update({ where: { id: studioId }, data: { storageUsedBytes: { decrement: photo.fileSizeBytes } } }),
  ]);
  return json({ deleted: id, bytesFreed: photo.fileSizeBytes });
});
