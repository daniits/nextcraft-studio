/**
 * A booking can cover several functions (Mehndi, Barat, Walima, or any custom one),
 * each with its own date and optional start time. They share one gallery PIN / QR.
 * Shared by the API routes and the admin UI.
 */

export type EventFunction = {
  type: string;
  date: string; // YYYY-MM-DD
  time?: string | null; // HH:MM (24h)
  /** Crew & drones booked for this function (website bookings) */
  photographers?: number;
  videographers?: number;
  drones?: number;
};

const count = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 20 ? v : undefined);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

/** Chronological order: by date, then by time (functions without a time go first that day). */
export function sortSchedule(list: EventFunction[]) {
  return list.slice().sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? ""));
}

/** "Mehndi · Barat · Walima" (each type once, in order). */
export function scheduleLabel(list: EventFunction[]) {
  return [...new Set(list.map((f) => f.type.trim()).filter(Boolean))].join(" · ");
}

/**
 * Reads the stored `schedule` JSON. Older events have none, so they fall back to a single
 * function built from eventType / eventDate. Never returns an empty list.
 */
export function normalizeSchedule(raw: unknown, eventType: string, eventDate: string): EventFunction[] {
  const list = Array.isArray(raw)
    ? raw
        .filter((f): f is Record<string, unknown> => Boolean(f) && typeof f === "object")
        .map((f) => {
          const fn: EventFunction = {
            type: typeof f.type === "string" ? f.type.trim() : "",
            date: typeof f.date === "string" ? f.date : "",
            time: typeof f.time === "string" && TIME_RE.test(f.time) ? f.time : null,
          };
          const p = count(f.photographers);
          const v = count(f.videographers);
          const d = count(f.drones);
          if (p !== undefined) fn.photographers = p;
          if (v !== undefined) fn.videographers = v;
          if (d !== undefined) fn.drones = d;
          return fn;
        })
        .filter((f) => f.type && DATE_RE.test(f.date))
    : [];
  return list.length ? sortSchedule(list) : [{ type: eventType, date: eventDate, time: null }];
}

/** "18:30" → "6:30 PM" */
export function fmtTime(time: string | null | undefined) {
  if (!time || !TIME_RE.test(time)) return "";
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "2P + 1V · 2 drones" — short crew summary for the dashboard ("" when not recorded). */
export function crewShort(f: EventFunction) {
  const parts = [];
  if (f.photographers || f.videographers) parts.push(`${f.photographers ?? 0}P + ${f.videographers ?? 0}V`);
  if (f.drones) parts.push(`${f.drones} drone${f.drones > 1 ? "s" : ""}`);
  return parts.join(" · ");
}
