/**
 * /api/events — studio events (protected, tenant-scoped).
 *   GET    → list this studio's events (+ photo & favourite counts)
 *   POST   → create an event with a unique 6-digit PIN; returns the gallery link and a
 *            ready-to-send WhatsApp URL with the QR link + PIN. Send `schedule` (one entry per
 *            function — Mehndi, Barat, Walima, custom… with date & optional time) or the
 *            older single `eventType` + `eventDate`.
 *   PATCH  → { id, ...changes }  payment (totalAmount, paidAmount, addPayment, markPaid),
 *            autoWatermark, lockDownloads, client/event details
 *   DELETE → ?id=  removes the event, its photos in R2, and frees the storage
 */
import { randomInt } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ApiError, handle, json, normalizePkPhone, parseBody, requireStudio, siteUrl } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { deleteObjects, r2Configured } from "@/lib/server/r2";
import { fmtTime, scheduleLabel, sortSchedule, type EventFunction } from "@/lib/schedule";
import { notifyClientConfirmed } from "@/lib/server/booking-notify";

const amount = z.number().int().min(0).max(100_000_000);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const scheduleSchema = z
  .array(
    z.object({
      type: z.string().trim().min(2, "Name each function").max(40),
      date: dateStr,
      time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM")
        .nullable()
        .optional(),
      photographers: z.number().int().min(0).max(20).optional(),
      videographers: z.number().int().min(0).max(20).optional(),
      drones: z.number().int().min(0).max(20).optional(),
    }),
  )
  .min(1, "Add at least one function")
  .max(15, "Too many functions");

const createSchema = z
  .object({
    clientName: z.string().trim().min(2).max(120),
    clientPhone: z.string().trim().max(20).optional(),
    eventType: z.string().trim().min(2).max(40).optional(),
    eventDate: dateStr.optional(),
    schedule: scheduleSchema.optional(),
    venue: z.string().trim().min(2).max(160),
    autoWatermark: z.boolean().optional(),
    lockDownloads: z.boolean().optional(),
    totalAmount: amount.nullable().optional(),
    paidAmount: amount.optional(),
  })
  .refine((b) => b.schedule || (b.eventType && b.eventDate), { message: "Add the event type and date" });

const updateSchema = z.object({
  id: z.string().uuid(),
  clientName: z.string().trim().min(2).max(120).optional(),
  clientPhone: z.string().trim().max(20).nullable().optional(),
  eventType: z.string().trim().min(2).max(40).optional(),
  eventDate: dateStr.optional(),
  /** Replaces all functions (eventType / eventDate are re-derived from it) */
  schedule: scheduleSchema.optional(),
  venue: z.string().trim().min(2).max(160).optional(),
  autoWatermark: z.boolean().optional(),
  lockDownloads: z.boolean().optional(),
  totalAmount: amount.nullable().optional(),
  paidAmount: amount.optional(),
  /** Record a new instalment (added to paidAmount) */
  addPayment: amount.optional(),
  /** Mark the whole bill as paid */
  markPaid: z.boolean().optional(),
  /** Confirm a website booking request */
  bookingStatus: z.enum(["AWAITING_CLIENT", "REQUEST", "CONFIRMED", "CANCELLED"]).optional(),
});

function toDate(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime()) || dt.getUTCDate() !== d) throw new ApiError(422, "Invalid event date");
  return dt;
}

/** Validates every date and derives the stored label / first date from the functions. */
function fromSchedule(list: EventFunction[]) {
  const schedule = sortSchedule(list.map((f) => ({ ...f, type: f.type.trim(), time: f.time || null })));
  schedule.forEach((f) => toDate(f.date));
  return { schedule, eventType: scheduleLabel(schedule), eventDate: toDate(schedule[0].date) };
}

/** PAID once the received amount covers the bill. */
function statusFor(total: number | null, paid: number, current: "PENDING" | "PAID") {
  if (total === null) return current;
  return paid >= total ? "PAID" : "PENDING";
}

export const GET = handle(async () => {
  const { studioId } = await requireStudio();
  const events = await db.event.findMany({
    where: { studioId },
    orderBy: { eventDate: "desc" },
    take: 500,
    include: { _count: { select: { photos: true } } },
  });
  const favs = await db.photo.groupBy({
    by: ["eventId"],
    where: { studioId, isFavorited: true },
    _count: { _all: true },
  });
  const favMap = new Map(favs.map((f) => [f.eventId, f._count._all]));
  return json({
    events: events.map(({ _count, ...e }) => ({ ...e, photoCount: _count.photos, favoriteCount: favMap.get(e.id) ?? 0 })),
  });
});

export const POST = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const body = await parseBody(req, createSchema);
  const { schedule, eventType, eventDate } = fromSchedule(body.schedule ?? [{ type: body.eventType!, date: body.eventDate! }]);
  const studio = await db.studio.findUniqueOrThrow({ where: { id: studioId }, select: { studioName: true } });

  const totalAmount = body.totalAmount ?? null;
  const paidAmount = body.paidAmount ?? 0;

  // PINs are unique across all studios — retry on the (rare) collision.
  let event;
  for (let attempt = 0; attempt < 10 && !event; attempt++) {
    try {
      event = await db.event.create({
        data: {
          studioId,
          clientName: body.clientName,
          clientPhone: body.clientPhone ? normalizePkPhone(body.clientPhone) : null,
          eventType,
          eventDate,
          schedule,
          venue: body.venue,
          pinCode: String(randomInt(100000, 1000000)),
          autoWatermark: body.autoWatermark ?? true,
          lockDownloads: body.lockDownloads ?? true,
          totalAmount,
          paidAmount,
          paymentStatus: statusFor(totalAmount, paidAmount, "PENDING"),
        },
      });
    } catch (err) {
      const isPinClash =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && String(err.meta?.target ?? "").includes("pin");
      if (!isPinClash) throw err;
    }
  }
  if (!event) throw new ApiError(503, "Couldn't generate a unique PIN, please retry");

  const galleryUrl = `${siteUrl()}/?pin=${event.pinCode}`;
  const pretty = (iso: string) =>
    toDate(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const whatsappMessage = [
    `Assalam o Alaikum ${event.clientName}! 🎉`,
    ``,
    schedule.length > 1
      ? `Your private ${studio.studioName} photo gallery for your ${event.eventType} is ready.`
      : `Your private ${studio.studioName} photo gallery for your ${event.eventType} on ${pretty(schedule[0].date)} is ready.`,
    ...(schedule.length > 1
      ? [``, ...schedule.map((f) => `• ${f.type} — ${pretty(f.date)}${f.time ? `, ${fmtTime(f.time)}` : ""}`)]
      : []),
    ``,
    `📲 Open your gallery: ${galleryUrl}`,
    `🔐 Your Event PIN: ${event.pinCode}`,
    ``,
    `Tap ❤ on your favourite photos and we'll design your album from your selection.`,
    `— ${studio.studioName}`,
  ].join("\n");
  const phone = event.clientPhone ?? "";
  const whatsappUrl = `https://wa.me/${phone}?text=${encodeURIComponent(whatsappMessage)}`;

  return json({ event, galleryUrl, whatsappUrl, whatsappMessage }, { status: 201 });
});

export const PATCH = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const { id, addPayment, markPaid, schedule, ...changes } = await parseBody(req, updateSchema);

  const current = await db.event.findFirst({ where: { id, studioId } });
  if (!current) throw new ApiError(404, "Event not found");

  const totalAmount = changes.totalAmount !== undefined ? changes.totalAmount : current.totalAmount;
  let paidAmount = changes.paidAmount ?? current.paidAmount;
  if (addPayment) paidAmount += addPayment;
  if (markPaid && totalAmount !== null) paidAmount = Math.max(paidAmount, totalAmount);

  const derived = schedule ? fromSchedule(schedule) : null;

  const data: Prisma.EventUpdateInput = {
    ...(changes.clientName !== undefined && { clientName: changes.clientName }),
    ...(changes.clientPhone !== undefined && { clientPhone: changes.clientPhone ? normalizePkPhone(changes.clientPhone) : null }),
    ...(derived
      ? derived
      : {
          // Older single-function edit: drop any stored schedule so it can't disagree.
          ...(changes.eventType !== undefined && { eventType: changes.eventType, schedule: Prisma.DbNull }),
          ...(changes.eventDate !== undefined && { eventDate: toDate(changes.eventDate), schedule: Prisma.DbNull }),
        }),
    ...(changes.venue !== undefined && { venue: changes.venue }),
    ...(changes.autoWatermark !== undefined && { autoWatermark: changes.autoWatermark }),
    ...(changes.lockDownloads !== undefined && { lockDownloads: changes.lockDownloads }),
    ...(changes.bookingStatus !== undefined && { bookingStatus: changes.bookingStatus }),
    totalAmount,
    paidAmount,
    paymentStatus: markPaid ? "PAID" : statusFor(totalAmount, paidAmount, current.paymentStatus),
  };

  const event = await db.event.update({ where: { id }, data });

  // Booking just confirmed → send the client their confirmation on WhatsApp automatically (Cloud API).
  // Meta only allows this within 24 h of the client's last message; otherwise the dashboard opens WhatsApp instead.
  // (Free text within 24 h of the client's last message, otherwise the approved template.)
  const whatsappSent =
    changes.bookingStatus === "CONFIRMED" && current.bookingStatus === "REQUEST" && Boolean(event.clientPhone)
      ? await notifyClientConfirmed(event.id)
      : false;
  return json({ event, whatsappSent });
});

export const DELETE = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) throw new ApiError(400, "A valid event id is required");

  const event = await db.event.findFirst({ where: { id, studioId }, select: { id: true } });
  if (!event) throw new ApiError(404, "Event not found");

  const photos = await db.photo.findMany({ where: { eventId: id }, select: { r2Key: true, fileSizeBytes: true } });
  const freed = photos.reduce((sum, p) => sum + p.fileSizeBytes, BigInt(0));
  if (photos.length && r2Configured()) await deleteObjects(photos.map((p) => p.r2Key));

  await db.$transaction([
    db.event.delete({ where: { id } }),
    db.studio.update({ where: { id: studioId }, data: { storageUsedBytes: { decrement: freed } } }),
  ]);
  return json({ deleted: id, photosRemoved: photos.length, bytesFreed: freed });
});
