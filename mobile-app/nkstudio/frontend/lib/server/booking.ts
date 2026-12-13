/**
 * Online bookings — shared by the website form (POST /api/bookings) and the WhatsApp bot.
 * Saves a booking straight into the studio dashboard as a REQUEST, with its bill and a gallery PIN.
 * Prices always come from lib/packages (never from the client).
 */
import { randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { packageById, packageLabel, quoteBooking, type PackageId } from "@/lib/packages";
import { normalizeSchedule, scheduleLabel, sortSchedule, type EventFunction } from "@/lib/schedule";
import { ApiError, normalizePkPhone } from "./api";
import { db } from "./db";

/** Studio (by its login email) that receives bookings from the website and WhatsApp. */
export const BOOKING_STUDIO_EMAIL = (process.env.BOOKING_STUDIO_EMAIL ?? "nomihanbhi1@gmail.com").trim().toLowerCase();

/** How many bookings one day can take before it counts as "fully booked" (WhatsApp bot). */
export const MAX_BOOKINGS_PER_DAY = Math.max(1, Number(process.env.MAX_BOOKINGS_PER_DAY) || 2);

export type BookingInput = {
  pkgId: PackageId;
  name: string;
  phone: string;
  venue: string;
  functions: { type: string; date: string; time?: string | null; photographers: number; videographers: number; drones: number }[];
};

export function bookingStudio() {
  return db.studio.findUnique({ where: { ownerEmail: BOOKING_STUDIO_EMAIL }, select: { id: true, studioName: true } });
}

export function toDate(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime()) || dt.getUTCDate() !== d) throw new ApiError(422, "One of the dates is not valid");
  return dt;
}

/** Today in Pakistan (UTC+5), as YYYY-MM-DD */
export const todayPk = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);

/** Bookings (confirmed or requested) that have a function on this date. */
export async function bookingsOn(studioId: string, date: string) {
  const day = toDate(date);
  // An event's functions span at most a couple of weeks — look back 21 days from the date
  const from = new Date(day.getTime() - 21 * 86_400_000);
  const events = await db.event.findMany({
    // Unconfirmed website bookings and cancelled ones don't hold a date
    where: { studioId, eventDate: { gte: from, lte: day }, bookingStatus: { in: ["REQUEST", "CONFIRMED"] } },
    select: { schedule: true, eventType: true, eventDate: true },
  });
  return events.filter((e) => normalizeSchedule(e.schedule, e.eventType, e.eventDate.toISOString().slice(0, 10)).some((f) => f.date === date)).length;
}

export async function isDayFull(studioId: string, date: string) {
  return (await bookingsOn(studioId, date)) >= MAX_BOOKINGS_PER_DAY;
}

/**
 * Validates and saves a booking. For fixed packages the crew comes from the package; the client
 * only chooses dates, times and drones. Returns the booking reference and total.
 */
export async function createBooking(studioId: string, input: BookingInput, status: "AWAITING_CLIENT" | "REQUEST" = "REQUEST") {
  const pkg = packageById(input.pkgId);
  let functions = input.functions;
  if (pkg) {
    functions = pkg.functions.map((pf) => {
      const chosen = input.functions.find((f) => f.type === pf.type);
      if (!chosen) throw new ApiError(422, `Please choose a date for the ${pf.type}`);
      return { ...chosen, type: pf.type, photographers: pf.crew.photographers, videographers: pf.crew.videographers };
    });
  }
  if (!functions.length) throw new ApiError(422, "Add at least one function");
  if (functions.some((f) => f.photographers + f.videographers === 0)) {
    throw new ApiError(422, "Each function needs at least one photographer or videographer");
  }
  const today = todayPk();
  if (functions.some((f) => f.date < today)) throw new ApiError(422, "Please choose future dates");
  functions.forEach((f) => toDate(f.date));

  const schedule: EventFunction[] = sortSchedule(
    functions.map((f) => ({
      type: f.type,
      date: f.date,
      time: f.time || null,
      photographers: f.photographers,
      videographers: f.videographers,
      drones: f.drones,
    })),
  );
  const quote = quoteBooking(input.pkgId, functions);

  let event;
  for (let attempt = 0; attempt < 10 && !event; attempt++) {
    try {
      event = await db.event.create({
        data: {
          studioId,
          clientName: input.name,
          clientPhone: normalizePkPhone(input.phone),
          eventType: scheduleLabel(schedule),
          eventDate: toDate(schedule[0].date),
          schedule: schedule as unknown as Prisma.InputJsonValue,
          venue: input.venue,
          pinCode: String(randomInt(100000, 1000000)),
          totalAmount: quote.total,
          paidAmount: 0,
          paymentStatus: "PENDING",
          bookingStatus: status,
          packageName: packageLabel(input.pkgId),
        },
        select: { id: true },
      });
    } catch (err) {
      const isPinClash =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && String(err.meta?.target ?? "").includes("pin");
      if (!isPinClash) throw err;
    }
  }
  if (!event) throw new ApiError(503, "Couldn't save the booking — please try again.");

  return { id: event.id, reference: `NK-${event.id.slice(0, 6).toUpperCase()}`, total: quote.total, schedule };
}
