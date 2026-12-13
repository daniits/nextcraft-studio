/**
 * WhatsApp notifications for the booking flow:
 *   website booking → client gets details + [Yes, confirm] [Cancel]          (template nk_booking_confirm_request)
 *   client confirms → admin gets the request + [Confirm booking] [Reject]   (template nk_booking_admin_request)
 *   admin confirms  → client gets the confirmation + gallery link & PIN      (free text, or template nk_booking_confirmed)
 * Templates are needed whenever we message someone who hasn't written to us in the last 24 hours.
 */
import { bookingConfirmedMessage, fmtDate, galleryLink } from "@/lib/admin-data";
import { pkr } from "@/lib/packages";
import { crewShort, fmtTime, normalizeSchedule } from "@/lib/schedule";
import { db } from "./db";
import { TEMPLATES, sendTemplate, sendText, whatsappConfigured } from "./whatsapp";

/** WhatsApp numbers that receive new booking requests (comma-separated, e.g. "923440691631,923001234567"). */
export const ADMIN_NUMBERS = (process.env.ADMIN_WHATSAPP_NUMBERS ?? "923440691631")
  .split(",")
  .map((n) => n.replace(/\D/g, ""))
  .filter((n) => n.length >= 10);

export const isAdminNumber = (phone: string) => ADMIN_NUMBERS.includes(phone.replace(/\D/g, ""));

export const bookingRef = (id: string) => `NK-${id.slice(0, 6).toUpperCase()}`;

async function loadEvent(eventId: string) {
  const e = await db.event.findUnique({
    where: { id: eventId },
    select: {
      id: true,
      studioId: true,
      clientName: true,
      clientPhone: true,
      eventType: true,
      eventDate: true,
      schedule: true,
      venue: true,
      totalAmount: true,
      paidAmount: true,
      packageName: true,
      pinCode: true,
      bookingStatus: true,
      studio: { select: { studioName: true } },
    },
  });
  if (!e) return null;
  return { ...e, schedule: normalizeSchedule(e.schedule, e.eventType, e.eventDate.toISOString().slice(0, 10)) };
}
type LoadedEvent = NonNullable<Awaited<ReturnType<typeof loadEvent>>>;

/** One line for template messages: "Royal Shaadi (Deal 2) · Mehndi Fri 4 Dec 7:00 PM (2P + 1V), Barat … · Rajanpur" */
function oneLine(e: LoadedEvent) {
  const fns = e.schedule
    .map((f) => {
      const crew = crewShort(f);
      return `${f.type} ${fmtDate(f.date, true).replace(/ \d{4}$/, "")}${f.time ? ` ${fmtTime(f.time)}` : ""}${crew ? ` (${crew})` : ""}`;
    })
    .join(", ");
  return [e.packageName, fns, e.venue].filter(Boolean).join(" · ");
}

const total = (e: LoadedEvent) => (e.totalAmount !== null ? pkr(e.totalAmount) : "to be confirmed");

/** Step 1 — right after a website booking: ask the client to confirm it on WhatsApp. */
export async function sendClientConfirmRequest(eventId: string) {
  if (!whatsappConfigured()) return false;
  const e = await loadEvent(eventId);
  if (!e?.clientPhone) return false;
  try {
    await sendTemplate(
      e.clientPhone,
      TEMPLATES.clientConfirm.name,
      [e.clientName, bookingRef(e.id), oneLine(e), total(e)],
      [`clientok:${e.id}`, `clientno:${e.id}`],
    );
    return true;
  } catch (err) {
    console.warn("[booking] client confirmation request not sent:", (err as Error).message);
    return false;
  }
}

/** Step 2 — the client confirmed: tell the admin(s), with Confirm / Reject buttons. */
export async function notifyAdminsNewRequest(eventId: string) {
  if (!whatsappConfigured() || !ADMIN_NUMBERS.length) return;
  const e = await loadEvent(eventId);
  if (!e) return;
  for (const admin of ADMIN_NUMBERS) {
    try {
      await sendTemplate(
        admin,
        TEMPLATES.adminRequest.name,
        [bookingRef(e.id), e.clientName, e.clientPhone ? `+${e.clientPhone}` : "not given", oneLine(e), total(e)],
        [`adminok:${e.id}`, `adminno:${e.id}`],
      );
    } catch (err) {
      console.warn(`[booking] admin ${admin} not notified:`, (err as Error).message);
    }
  }
}

/**
 * Step 3 — the studio confirmed: send the client their confirmation, gallery link and PIN.
 * Free text works within 24 h of the client's last message; otherwise the approved template is used.
 */
export async function notifyClientConfirmed(eventId: string) {
  if (!whatsappConfigured()) return false;
  const e = await loadEvent(eventId);
  if (!e?.clientPhone) return false;
  try {
    await sendText(e.clientPhone, bookingConfirmedMessage({ ...e, packageName: e.packageName }, e.studio.studioName));
    return true;
  } catch {
    try {
      await sendTemplate(e.clientPhone, TEMPLATES.clientConfirmed.name, [
        e.clientName,
        bookingRef(e.id),
        oneLine(e),
        total(e),
        galleryLink(e.pinCode),
        e.pinCode,
      ]);
      return true;
    } catch (err) {
      console.warn("[booking] client confirmation not sent:", (err as Error).message);
      return false;
    }
  }
}

/** The studio rejected the request — let the client know (free text; they wrote to us recently). */
export async function notifyClientRejected(eventId: string) {
  if (!whatsappConfigured()) return false;
  const e = await loadEvent(eventId);
  if (!e?.clientPhone) return false;
  try {
    await sendText(
      e.clientPhone,
      `Assalam o Alaikum ${e.clientName}. We're sorry — ${e.studio.studioName} can't take booking *${bookingRef(e.id)}* for these dates. Type *agent* to talk to us about other dates, or *menu* to make a new booking. 🙏`,
    );
    return true;
  } catch (err) {
    console.warn("[booking] rejection not sent:", (err as Error).message);
    return false;
  }
}

/** Admin tapped [Confirm booking] or [Reject] on a request. Returns the reply for the admin. */
export async function adminDecision(approve: boolean, eventId: string) {
  const e = await loadEvent(eventId);
  if (!e) return `That booking no longer exists.`;
  const ref = bookingRef(e.id);
  const { count } = await db.event.updateMany({
    where: { id: e.id, bookingStatus: "REQUEST" },
    data: { bookingStatus: approve ? "CONFIRMED" : "CANCELLED" },
  });
  if (!count) {
    const now = e.bookingStatus === "CONFIRMED" ? "already confirmed" : e.bookingStatus === "CANCELLED" ? "already cancelled" : "not waiting for you yet";
    return `Booking *${ref}* is ${now}.`;
  }
  if (approve) {
    const sent = await notifyClientConfirmed(e.id);
    return sent
      ? `✅ *${ref}* confirmed — ${e.clientName} got the confirmation, gallery link and PIN on WhatsApp.`
      : `✅ *${ref}* confirmed, but I couldn't WhatsApp ${e.clientName}${e.clientPhone ? ` (+${e.clientPhone})` : ""} — please message them yourself.`;
  }
  const sent = await notifyClientRejected(e.id);
  return `❌ *${ref}* rejected${sent ? ` — ${e.clientName} has been told.` : `. I couldn't WhatsApp ${e.clientName}, please let them know.`}`;
}
