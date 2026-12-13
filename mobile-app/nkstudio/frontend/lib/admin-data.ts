/**
 * Helpers for the studio admin dashboard (/admin): formatting, status rules, links.
 * All data now comes from the database via GET /api/dashboard (see lib/admin-client.ts).
 */
import { SITE } from "./config";
import type { DashEvent, PlanType } from "./dashboard-types";
import { fmtTime } from "./schedule";

export const ADMIN_EVENT_TYPES = ["Wedding", "Barat", "Walima", "Mehndi", "Nikkah", "Bridal Shoot", "Corporate"] as const;

export const GEAR_CATEGORIES = ["Camera", "Lens", "Drone", "Lighting", "Stabilizer", "Audio", "Props"] as const;

/** Placeholder SaaS prices (PKR / month) — set your real pricing here. */
export const PLAN_PRICES: Record<PlanType, number> = { FREE: 0, PRO: 6500, ENTERPRISE: 14000 };
export const PLAN_FEATURES: Record<PlanType, string[]> = {
  FREE: ["QR galleries", "Client favourites", "WhatsApp sharing", "Ads shown in client galleries"],
  PRO: ["Everything in Free", "No ads for your clients", "Payment-locked downloads", "Gear inventory"],
  ENTERPRISE: ["Everything in Pro", "Custom domain", "Team accounts", "Priority support"],
};

/* ---------------- Dates ---------------- */

/** Today's date in Pakistan (YYYY-MM-DD) — the studio's working day. */
export function todayISO(now = new Date()) {
  return new Date(now.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function fmtDate(iso: string, withDay = false) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const s = `${d} ${MONTHS[m - 1]} ${y}`;
  return withDay ? `${DAYS[dt.getUTCDay()]}, ${s}` : s;
}

export function dateParts(iso: string) {
  const [, m, d] = iso.split("-").map(Number);
  return { day: String(d).padStart(2, "0"), month: MONTHS[m - 1] };
}

export function timeAgo(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

/** "27 Nov, 7:00 PM" · "4 Dec – 6 Dec" (several days) · "27 Nov" (no time set) */
export function eventWhen(e: Pick<DashEvent, "eventDate" | "schedule">) {
  const list = e.schedule?.length ? e.schedule : [{ type: "", date: e.eventDate, time: null }];
  const first = list[0];
  const last = list[list.length - 1];
  const short = (iso: string) => {
    const { day, month } = dateParts(iso);
    return `${Number(day)} ${month}`;
  };
  if (first.date !== last.date) return `${short(first.date)} – ${short(last.date)}`;
  return first.time ? `${short(first.date)}, ${fmtTime(first.time)}` : short(first.date);
}

/** Label for event dropdowns: "Hamza & Sehar · Wedding — 27 Nov, 7:00 PM" */
export const eventOptionLabel = (e: Pick<DashEvent, "clientName" | "eventType" | "eventDate" | "schedule">) =>
  `${e.clientName} · ${e.eventType} — ${eventWhen(e)}`;

/** WhatsApp to the client when the studio confirms a (website) booking. */
export function bookingConfirmedMessage(
  e: Pick<DashEvent, "clientName" | "packageName" | "schedule" | "venue" | "totalAmount" | "paidAmount" | "pinCode">,
  studioName: string,
) {
  return [
    `Assalam o Alaikum ${e.clientName}! ✅`,
    ``,
    `Your booking with ${studioName} is *confirmed*${e.packageName ? ` — ${e.packageName}` : ""}.`,
    ``,
    ...e.schedule.map((f) => `• ${f.type} — ${fmtDate(f.date, true)}${f.time ? `, ${fmtTime(f.time)}` : ""}`),
    `📍 ${e.venue}`,
    ...(e.totalAmount !== null
      ? [
          ``,
          `💰 Total: ${pkr(e.totalAmount)}${e.paidAmount ? ` · received ${pkr(e.paidAmount)}` : ""}`,
          `To lock your dates please send the advance — reply here and we'll share the payment details.`,
        ]
      : []),
    ``,
    `📲 Your private photo gallery: ${galleryLink(e.pinCode)}`,
    `🔐 Event PIN: ${e.pinCode} (photos appear here during your event)`,
    ``,
    `JazakAllah! — ${studioName}`,
  ].join("\n");
}

/* ---------------- Status rules ---------------- */

export type EventStatus = "Live" | "Upcoming" | "Completed";

/** Date of the booking's last function (a Mehndi→Walima booking stays upcoming until the Walima). */
export const lastDateOf = (e: Pick<DashEvent, "eventDate" | "schedule">) =>
  e.schedule?.length ? e.schedule[e.schedule.length - 1].date : e.eventDate;

/** Live = photos are in the QR gallery; otherwise upcoming or completed by date. */
export function eventStatus(e: DashEvent, today: string): EventStatus {
  if (e.photoCount > 0) return "Live";
  return lastDateOf(e) >= today ? "Upcoming" : "Completed";
}

export type PayState = "Paid" | "Partial" | "Overdue" | "Unpaid" | "No bill";

export function payState(e: DashEvent, today: string): PayState {
  if (e.paymentStatus === "PAID") return "Paid";
  if (e.totalAmount === null) return "No bill";
  if (lastDateOf(e) < today) return "Overdue";
  return e.paidAmount > 0 ? "Partial" : "Unpaid";
}

export const balanceOf = (e: DashEvent) =>
  e.totalAmount === null || e.paymentStatus === "PAID" || !isActiveBooking(e) ? 0 : Math.max(0, e.totalAmount - e.paidAmount);

/** Counts as a real booking (not cancelled, not an unconfirmed website booking) */
export const isActiveBooking = (e: Pick<DashEvent, "bookingStatus">) => e.bookingStatus === "REQUEST" || e.bookingStatus === "CONFIRMED";

/* ---------------- Formatting ---------------- */

export function pkr(n: number) {
  return "PKR " + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 4) return `${(bytes / 1024 ** 4).toFixed(1)} TB`;
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function formatPin(pin: string) {
  return `${pin.slice(0, 3)} ${pin.slice(3)}`;
}

/* ---------------- Links ---------------- */

/** "0300-1234567" / "+92 300 1234567" / "3001234567" -> "923001234567" */
export function normalizePkPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("0092")) d = d.slice(2);
  else if (d.startsWith("0")) d = "92" + d.slice(1);
  else if (d.length === 10 && d.startsWith("3")) d = "92" + d;
  return d;
}

/** WhatsApp link to a specific client (or the contact picker when no number is given). */
export function waTo(phone: string | null | undefined, text: string) {
  return `https://wa.me/${normalizePkPhone(phone ?? "")}?text=${encodeURIComponent(text)}`;
}

export function galleryLink(pin: string) {
  return `${SITE.url}/?pin=${pin}`;
}
