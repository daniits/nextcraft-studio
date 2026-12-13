/**
 * Studio team (cameramen, assistants…) and the WhatsApp "duty" message the admin sends them:
 * which event, when, where, and which gear they're responsible for.
 * Shared by the API (normalizeTeam) and the admin UI (crewDutyMessage).
 */
import { fmtTime, type EventFunction } from "./schedule";

export type TeamMember = { name: string; phone: string | null };

/** Reads Studio.team JSON safely (unknown shape → empty list). */
export function normalizeTeam(raw: unknown): TeamMember[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m) =>
      typeof m === "string"
        ? { name: m.trim(), phone: null }
        : m && typeof m === "object"
          ? {
              name: typeof (m as { name?: unknown }).name === "string" ? (m as { name: string }).name.trim() : "",
              phone: typeof (m as { phone?: unknown }).phone === "string" && (m as { phone: string }).phone ? (m as { phone: string }).phone : null,
            }
          : { name: "", phone: null },
    )
    .filter((m) => m.name.length >= 2);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function longDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAYS[dt.getUTCDay()]}, ${d} ${MONTHS[m - 1]} ${y}`;
}

/** WhatsApp message telling a team member their event, timings, venue and gear. */
export function crewDutyMessage({
  person,
  clientName,
  eventType,
  schedule,
  venue,
  gear,
  studioName,
}: {
  person: string;
  clientName: string;
  eventType: string;
  schedule: EventFunction[];
  venue: string;
  gear: string[];
  studioName: string;
}) {
  const when = schedule.map((f) => `• ${f.type} — ${longDate(f.date)}${f.time ? `, ${fmtTime(f.time)}` : ""}`);
  return [
    `Assalam o Alaikum ${person}! 👋`,
    ``,
    `📸 Your duty: *${clientName}* (${eventType})`,
    ...when,
    `📍 Venue: ${venue}`,
    ...(gear.length ? [``, `🎒 Gear you're responsible for:`, ...gear.map((g) => `• ${g}`)] : []),
    ``,
    `Please charge batteries, empty memory cards and reach on time. Reply 👍 to confirm.`,
    `— ${studioName}`,
  ].join("\n");
}
