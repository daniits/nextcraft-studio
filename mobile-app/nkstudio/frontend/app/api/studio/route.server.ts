/**
 * PATCH /api/studio — protected. Edit the signed-in studio's profile.
 * Body: { studioName?, whatsappNumber?, team? }   team = [{ name, phone? }] for the gear dropdown & WhatsApp duty messages
 */
import { z } from "zod";
import { handle, json, normalizePkPhone, parseBody, requireStudio } from "@/lib/server/api";
import { db } from "@/lib/server/db";

const schema = z
  .object({
    studioName: z.string().trim().min(2, "Studio name is too short").max(80).optional(),
    whatsappNumber: z.string().trim().max(20).nullable().optional(),
    team: z
      .array(
        z.object({
          name: z.string().trim().min(2, "Each name needs at least 2 letters").max(80),
          phone: z.string().trim().max(20).nullable().optional(),
        }),
      )
      .max(100)
      .optional(),
  })
  .refine((v) => v.studioName !== undefined || v.whatsappNumber !== undefined || v.team !== undefined, "Nothing to update");

export const PATCH = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const body = await parseBody(req, schema);
  const studio = await db.studio.update({
    where: { id: studioId },
    data: {
      ...(body.studioName !== undefined && { studioName: body.studioName }),
      ...(body.whatsappNumber !== undefined && { whatsappNumber: body.whatsappNumber ? normalizePkPhone(body.whatsappNumber) : null }),
      // Same name once (case-insensitive), in the order given; numbers stored as 923001234567
      ...(body.team !== undefined && {
        team: body.team
          .filter((m, i, all) => all.findIndex((x) => x.name.toLowerCase() === m.name.toLowerCase()) === i)
          .map((m) => ({ name: m.name, phone: m.phone ? normalizePkPhone(m.phone) || null : null })),
      }),
    },
    select: { id: true, studioName: true, whatsappNumber: true, slug: true, team: true },
  });
  return json({ studio });
});
