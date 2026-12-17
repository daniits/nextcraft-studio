import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Round to 2 decimals, avoiding float noise (0.1 + 0.2). */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Round liters to 3 decimals (ml precision). */
export function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function formatRs(n: number | null | undefined, opts: { prefix?: boolean } = {}): string {
  const v = round2(Number(n ?? 0));
  const s = v.toLocaleString("en-PK", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return opts.prefix === false ? s : `Rs. ${s}`;
}

export function formatNum(n: number | null | undefined, maxFrac = 2): string {
  return Number(n ?? 0).toLocaleString("en-PK", { maximumFractionDigits: maxFrac });
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const dt = typeof d === "string" ? new Date(d) : d;
  return `${formatDate(dt)} ${dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
}

/** yyyy-mm-dd in local time (for <input type="date">). */
export function toDateInput(d: Date = new Date()): string {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

/**
 * Normalise a Pakistani mobile number to WhatsApp format 923XXXXXXXXX.
 * Accepts 03001234567, +92 300 1234567, 3001234567, 923001234567.
 * Returns null when empty; returns the digits unchanged if they don't look Pakistani.
 */
export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let d = input.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("0092")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 11) d = "92" + d.slice(1);
  else if (d.startsWith("3") && d.length === 10) d = "92" + d;
  return d;
}

/**
 * Up to 2 mobile numbers typed in one box, e.g. "0300-1234567 - 0311 7654321" → ["923001234567", "923117654321"].
 * Dashes/spaces inside a number are fine: digits are collected until a full number (11 digits from 0, 12 from 92) is read.
 */
export function splitPhones(input: string | null | undefined): [string | null, string | null] {
  if (!input) return [null, null];
  const nums: string[] = [];
  let cur = "";
  for (const tok of input.split(/[^0-9]+/).filter(Boolean)) {
    cur += tok;
    const full = cur.startsWith("0092") ? 14 : cur.startsWith("92") ? 12 : cur.startsWith("3") ? 10 : 11;
    if (cur.length >= full) {
      nums.push(cur);
      cur = "";
    }
  }
  if (cur) nums.push(cur);
  const [a, b] = nums.map((n) => normalizePhone(n));
  return [a ?? null, b && b !== a ? b : null];
}

/** Numbers a WhatsApp message goes to: the first and, when there is one, the second (never the same number twice). */
export function phoneList(phone?: string | null, phone2?: string | null): string[] {
  return [...new Set([phone, phone2].filter((n): n is string => !!n))];
}

/** "923001234567 - 923117654321" for display (second number only when present). */
export function phonesText(phone?: string | null, phone2?: string | null): string {
  return [phone, phone2].filter(Boolean).join(" - ");
}

/** "923111630631" → "0311-1630631" (easy to read / dial). Other numbers unchanged. */
export function prettyPhone(n?: string | null): string {
  if (!n) return "";
  const d = n.startsWith("92") && n.length === 12 ? `0${n.slice(2)}` : n;
  return /^03\d{9}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
}

/** "lea 1234" -> "LEA-1234" (display form). */
export function formatPlate(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** "LEA-1234" -> "LEA1234" (matching key). */
export function plateKey(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Local yyyy-mm-dd → Date at local noon (so the day never shifts across timezones). Empty → now. */
export function dayDate(d?: string | null): Date {
  return d ? new Date(`${d.slice(0, 10)}T12:00:00`) : new Date();
}

/** Khata entry time: today (or no date) = right now, so same-day entries keep their order; other days = that day. */
export function entryDate(d?: string | null): Date {
  return !d || d.slice(0, 10) === toDateInput() ? new Date() : dayDate(d);
}

/** Edited entry date: same day as before → keep the original time (order stays), else that day at noon. */
export function editedDate(d: string | null | undefined, prev: Date): Date {
  if (!d || d.slice(0, 10) === toDateInput(prev)) return prev;
  return dayDate(d);
}

/** Expense row data: if quantity & unitPrice are both given, amount = quantity × unitPrice. */
export function expenseData(d: {
  date?: string | null; category: string; quantity?: number | null; unitPrice?: number | null;
  amount: number; paidTo?: string | null; method: string; note?: string | null; isPaid?: boolean;
}) {
  const hasQty = !!d.quantity && !!d.unitPrice;
  const isPaid = d.isPaid ?? true;
  return {
    isPaid,
    paidAt: isPaid ? new Date() : null,
    date: dayDate(d.date),
    category: d.category,
    quantity: hasQty ? d.quantity! : null,
    unitPrice: hasQty ? round2(d.unitPrice!) : null,
    amount: round2(hasQty ? d.quantity! * d.unitPrice! : d.amount),
    paidTo: d.paidTo ?? null,
    method: d.method,
    note: d.note ?? null,
  };
}

export function addMonths(date: Date, months: number): Date {
  const whole = Math.trunc(months);
  const frac = months - whole;
  const d = new Date(date);
  d.setMonth(d.getMonth() + whole);
  if (frac) d.setDate(d.getDate() + Math.round(frac * 30));
  return d;
}
