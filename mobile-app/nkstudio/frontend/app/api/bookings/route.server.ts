/**
 * POST /api/bookings — PUBLIC. The website / app booking form ("Book Now").
 * Body: { pkgId, name, phone, venue, functions: [{ type, date, time?, photographers, videographers, drones }], website? }
 *
 * Saves the booking as AWAITING_CLIENT (with its bill and a gallery PIN). The client then confirms it
 * on WhatsApp ("Confirm my booking NK-XXXXXX" → the bot shows the details → ✅), which turns it into a
 * REQUEST for the studio to confirm. See lib/server/booking.ts and lib/server/wa-bot-extras.ts.
 */
import { z } from "zod";
import { ApiError, handle, json, parseBody, preflight } from "@/lib/server/api";
import { bookingStudio, createBooking } from "@/lib/server/booking";
import { sendClientConfirmRequest } from "@/lib/server/booking-notify";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const crew = z.number().int().min(0).max(6);

const schema = z.object({
  pkgId: z.enum(["classic", "royal", "shahi", "custom"]),
  name: z.string().trim().min(2, "Please enter your name").max(120),
  phone: z
    .string()
    .trim()
    .max(20)
    .refine((p) => {
      const d = p.replace(/\D/g, "").length;
      return d >= 10 && d <= 13;
    }, "Please enter a valid WhatsApp number"),
  venue: z.string().trim().min(2, "Please enter the venue or city").max(160),
  functions: z
    .array(
      z.object({
        type: z.string().trim().min(2).max(40),
        date: dateStr,
        time: z
          .string()
          .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
          .nullable()
          .optional(),
        photographers: crew,
        videographers: crew,
        drones: z.number().int().min(0).max(3),
      }),
    )
    .min(1, "Add at least one function")
    .max(8),
  /** Honeypot — real people never fill this hidden field */
  website: z.string().max(200).optional(),
});

export const OPTIONS = (req: Request) => preflight(req);

export const POST = handle(
  async (req: Request) => {
    if (!rateLimit(`booking:${clientIp(req)}`, 6, 60 * 60_000).ok) {
      throw new ApiError(429, "Too many bookings from this connection — please message us on WhatsApp instead.");
    }
    const { website, ...booking } = await parseBody(req, schema);
    if (website) return json({ ok: true }); // bot — pretend it worked

    const studio = await bookingStudio();
    if (!studio) throw new ApiError(503, "Online booking isn't set up yet — please send your booking on WhatsApp.");

    const saved = await createBooking(studio.id, booking, "AWAITING_CLIENT");
    // WhatsApp the client their booking with [Yes, confirm] [Cancel] (approved template)
    const whatsappSent = await sendClientConfirmRequest(saved.id);
    return json({ ok: true, reference: saved.reference, total: saved.total, studioName: studio.studioName, whatsappSent }, { status: 201 });
  },
  { cors: true },
);
