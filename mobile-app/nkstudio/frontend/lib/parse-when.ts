/**
 * Reads a date (and optional time) the way clients type it on WhatsApp:
 *   "4 Dec 7pm", "04/12/2026", "4-12", "Dec 4 at 8:30 pm", "5 december 7 baje", "12.1.27 19:30"
 * Day comes before month for numeric dates (Pakistan). Without a year, the next upcoming date is used.
 */

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");

function valid(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Returns { date: "YYYY-MM-DD", time: "HH:MM" | null } or null if no date was found. */
export function parseWhen(input: string, today: string): { date: string; time: string | null } | null {
  let text = ` ${input.toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ")} `;

  // ---- time ----
  let time: string | null = null;
  const ampm = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/);
  const h24 = text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const baje = text.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*baje\b/);
  if (ampm) {
    let h = Number(ampm[1]) % 12;
    if (ampm[3] === "pm") h += 12;
    const m = Number(ampm[2] ?? 0);
    if (h < 24 && m < 60) time = `${pad(h)}:${pad(m)}`;
    text = text.replace(ampm[0], " ");
  } else if (h24) {
    time = `${pad(Number(h24[1]))}:${h24[2]}`;
    text = text.replace(h24[0], " ");
  } else if (baje) {
    // "7 baje" — functions are in the afternoon/evening, so 1–11 means PM
    let h = Number(baje[1]);
    if (h >= 1 && h <= 11) h += 12;
    const m = Number(baje[2] ?? 0);
    if (h < 24 && m < 60) time = `${pad(h)}:${pad(m)}`;
    text = text.replace(baje[0], " ");
  }

  // ---- date ----
  let d: number | undefined;
  let mo: number | undefined;
  let y: number | undefined;
  const numeric = text.match(/\b(\d{1,2})[/\-.](\d{1,2})(?:[/\-.](\d{2,4}))?\b/);
  const dayFirst = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(?:of\s+)?([a-z]{3,9})\b(?:\s+(\d{4}))?/);
  const monthFirst = text.match(/\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:\s+(\d{4}))?/);
  if (numeric) {
    [d, mo] = [Number(numeric[1]), Number(numeric[2])];
    if (numeric[3]) y = Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]);
  } else if (dayFirst && MONTHS[dayFirst[2]]) {
    [d, mo] = [Number(dayFirst[1]), MONTHS[dayFirst[2]]];
    if (dayFirst[3]) y = Number(dayFirst[3]);
  } else if (monthFirst && MONTHS[monthFirst[1]]) {
    [d, mo] = [Number(monthFirst[2]), MONTHS[monthFirst[1]]];
    if (monthFirst[3]) y = Number(monthFirst[3]);
  }
  if (!d || !mo) {
    // "aaj"/"today", "kal"/"tomorrow" (in a booking, "kal" means tomorrow)
    const rel = /\b(today|aaj)\b/.test(text) ? 0 : /\b(tomorrow|kal)\b/.test(text) ? 1 : null;
    if (rel === null) return null;
    const [ty, tm, td] = today.split("-").map(Number);
    const dt = new Date(Date.UTC(ty, tm - 1, td + rel));
    return { date: dt.toISOString().slice(0, 10), time };
  }

  const [ty] = today.split("-").map(Number);
  if (!y) {
    y = ty;
    if (`${y}-${pad(mo)}-${pad(d)}` < today) y += 1; // already passed this year → next year
  }
  if (!valid(y, mo, d)) return null;
  return { date: `${y}-${pad(mo)}-${pad(d)}`, time };
}
