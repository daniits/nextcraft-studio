/**
 * GET /api/dashboard — everything the studio admin screen needs, in one request (tenant-scoped).
 * Studio profile + storage, events (with photo/favourite counts, storage, crew), gear, latest favourites.
 */
import type { Dashboard } from "@/lib/dashboard-types";
import { PLAN_LIMIT_BYTES, handle, json, requireStudio } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { presignDownload, r2Configured } from "@/lib/server/r2";
import { normalizeSchedule } from "@/lib/schedule";
import { normalizeTeam } from "@/lib/team";

export const GET = handle(async () => {
  const { studioId } = await requireStudio();

  const [studio, events, props, favPhotos, perEvent, favPerEvent] = await Promise.all([
    db.studio.findUniqueOrThrow({
      where: { id: studioId },
      select: { id: true, studioName: true, slug: true, ownerEmail: true, whatsappNumber: true, logoUrl: true, planType: true, storageUsedBytes: true, team: true },
    }),
    db.event.findMany({
      where: { studioId },
      orderBy: { eventDate: "asc" },
      include: { props: { select: { id: true, itemName: true, assignedTo: true }, orderBy: { itemName: "asc" } } },
    }),
    db.propItem.findMany({
      where: { studioId },
      orderBy: [{ category: "asc" }, { itemName: "asc" }],
      include: { event: { select: { clientName: true, eventType: true } } },
    }),
    db.photo.findMany({
      where: { studioId, isFavorited: true },
      orderBy: { favoritedAt: "desc" },
      take: 40,
      select: { id: true, eventId: true, fileName: true, r2Key: true, favoritedAt: true, createdAt: true },
    }),
    db.photo.groupBy({ by: ["eventId"], where: { studioId }, _count: { _all: true }, _sum: { fileSizeBytes: true } }),
    db.photo.groupBy({ by: ["eventId"], where: { studioId, isFavorited: true }, _count: { _all: true } }),
  ]);

  const counts = new Map(perEvent.map((p) => [p.eventId, { n: p._count._all, bytes: Number(p._sum.fileSizeBytes ?? 0) }]));
  const favCounts = new Map(favPerEvent.map((f) => [f.eventId, f._count._all]));
  const canSign = r2Configured();

  const data: Dashboard = {
    studio: {
      ...studio,
      storageUsedBytes: Number(studio.storageUsedBytes),
      storageLimitBytes: Number(PLAN_LIMIT_BYTES[studio.planType]),
      team: normalizeTeam(studio.team),
    },
    events: events.map((e) => ({
      id: e.id,
      clientName: e.clientName,
      clientPhone: e.clientPhone,
      eventType: e.eventType,
      eventDate: e.eventDate.toISOString().slice(0, 10),
      schedule: normalizeSchedule(e.schedule, e.eventType, e.eventDate.toISOString().slice(0, 10)),
      venue: e.venue,
      pinCode: e.pinCode,
      paymentStatus: e.paymentStatus,
      bookingStatus: e.bookingStatus,
      packageName: e.packageName,
      autoWatermark: e.autoWatermark,
      lockDownloads: e.lockDownloads,
      totalAmount: e.totalAmount,
      paidAmount: e.paidAmount,
      photoCount: counts.get(e.id)?.n ?? 0,
      favoriteCount: favCounts.get(e.id) ?? 0,
      storageBytes: counts.get(e.id)?.bytes ?? 0,
      crew: [...new Set(e.props.map((p) => p.assignedTo).filter((n): n is string => Boolean(n)))],
      gear: e.props.map((p) => ({ id: p.id, itemName: p.itemName, assignedTo: p.assignedTo })),
      createdAt: e.createdAt.toISOString(),
    })),
    props: props.map((p) => ({
      id: p.id,
      itemName: p.itemName,
      category: p.category,
      serial: p.serial,
      note: p.note,
      status: p.status,
      assignedTo: p.assignedTo,
      eventId: p.eventId,
      eventLabel: p.event ? `${p.event.clientName} · ${p.event.eventType}` : null,
    })),
    favorites: await Promise.all(
      favPhotos.map(async (f) => ({
        photoId: f.id,
        eventId: f.eventId,
        fileName: f.fileName,
        favoritedAt: (f.favoritedAt ?? f.createdAt).toISOString(),
        thumbUrl: canSign ? await presignDownload(f.r2Key, { expiresIn: 3600 }) : null,
      })),
    ),
    plans: (["FREE", "PRO", "ENTERPRISE"] as const).map((planType) => ({
      planType,
      name: planType === "FREE" ? "Free" : planType === "PRO" ? "Pro" : "Enterprise",
      storageBytes: Number(PLAN_LIMIT_BYTES[planType]),
    })),
    serverTime: new Date().toISOString(),
  };

  return json(data);
});
