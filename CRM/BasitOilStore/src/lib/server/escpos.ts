import "server-only";
/**
 * ESC/POS documents for 58/80mm thermal printers.
 *
 * Sent RAW to the printer (see raw-print.ts), so they print crisply with any Windows driver,
 * including "Generic / Text Only": full paper width, bold/double-size headings, ✓ boxes, auto-cut.
 */
import type { Expense } from "@prisma/client";
import type { getInvoice } from "./pos";
import type { Settings } from "./settings";
import { formatDate, formatDateTime, formatNum, formatRs } from "@/lib/utils";
import { invoiceFilters } from "@/lib/stock";

type FullInvoice = NonNullable<Awaited<ReturnType<typeof getInvoice>>>;

const ESC = 0x1b;
const GS = 0x1d;

/** Characters per line for Font A: 80mm → 48, 58mm → 32. */
export function charsForWidth(widthMm: number, override?: string) {
  const o = Number(override);
  if (o >= 16 && o <= 80) return Math.round(o);
  return widthMm >= 76 ? 48 : widthMm >= 56 ? 32 : 24;
}

/** Map text to printer code page PC437 bytes. */
function encode(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c >= 0x20 && c < 0x7f) out.push(c);
    else if (ch === "\n") out.push(0x0a);
    else if (ch === "✓" || ch === "✔" || ch === "√") out.push(0xfb); // √ in PC437
    else if (ch === "–" || ch === "—" || ch === "·") out.push(0x2d);
    else if (ch === " ") out.push(0x20);
    else out.push(0x3f); // ?
  }
  return out;
}

class Doc {
  private bytes: number[] = [];
  private scaleW = 1;

  constructor(readonly width: number) {
    this.raw(ESC, 0x40); // initialise
    this.raw(ESC, 0x74, 0x00); // code page PC437
  }

  private raw(...b: number[]) {
    this.bytes.push(...b);
    return this;
  }
  /** Usable characters on the current line at the current text size. */
  get cols() {
    return Math.floor(this.width / this.scaleW);
  }
  align(a: "left" | "center" | "right") {
    return this.raw(ESC, 0x61, a === "left" ? 0 : a === "center" ? 1 : 2);
  }
  bold(on = true) {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }
  /** Character size multiplier 1–8 (GS ! n). */
  size(w: number, h: number) {
    const cw = Math.max(1, Math.min(8, Math.round(w)));
    const ch = Math.max(1, Math.min(8, Math.round(h)));
    this.scaleW = cw;
    return this.raw(GS, 0x21, ((cw - 1) << 4) | (ch - 1));
  }
  line(s = "") {
    for (const l of wrap(s, this.cols)) this.raw(...encode(l), 0x0a);
    return this;
  }
  rule(ch = "-") {
    return this.line(ch.repeat(this.cols));
  }
  /** "Label ........ value" on one line (value right-aligned), wrapping if needed. */
  pair(left: string, right: string) {
    const gap = this.cols - left.length - right.length;
    if (gap >= 1) return this.line(left + " ".repeat(gap) + right);
    this.line(left);
    return this.line(right.padStart(this.cols));
  }
  /** "Label     : value" (fixed label column). */
  kv(label: string, value: string, labelW = 12) {
    const first = `${label.padEnd(labelW)}: `;
    const rest = wrap(value, this.cols - first.length);
    rest.forEach((v, i) => this.line((i === 0 ? first : " ".repeat(first.length)) + v));
    return this;
  }
  feed(n = 1) {
    return this.raw(ESC, 0x64, n);
  }
  cut() {
    // GS V 66 n: feed n dots then partial cut — feeds just past the cutter blade (~3 lines), no blank tail
    return this.raw(GS, 0x56, 0x42, 0x78); // ignored by printers without a cutter
  }
  buffer() {
    return Buffer.from(this.bytes);
  }
}

function wrap(s: string, width: number): string[] {
  if (s.length <= width) return [s];
  const out: string[] = [];
  let cur = "";
  for (const word of s.split(" ")) {
    if (!cur) cur = word;
    else if ((cur + " " + word).length <= width) cur += " " + word;
    else {
      out.push(cur);
      cur = word;
    }
    while (cur.length > width) {
      out.push(cur.slice(0, width));
      cur = cur.slice(width);
    }
  }
  if (cur) out.push(cur);
  return out;
}

const money = (n: number) => formatRs(n, { prefix: false });

/** Shop name as big as fits on one line: short names like "BASIT" print 4×, long names 2× (wraps if needed). */
function shopTitle(d: Doc, name: string) {
  const n = name.trim() || "BASIT OIL STORE";
  const scale = Math.max(2, Math.min(4, Math.floor(d.width / n.length)));
  return d.align("center").bold().size(scale, scale).line(n).size(1, 1).bold(false);
}

function header(d: Doc, s: Settings) {
  shopTitle(d, s.shopName);
  if (s.shopTagline) {
    // a bit bigger than normal text: 2× when it fits on one line, else double height only
    const t = s.shopTagline.trim();
    const w = t.length * 2 <= d.width ? 2 : 1;
    d.bold().size(w, 2).line(t).size(1, 1).bold(false);
  }
  if (s.shopAddress) d.line(s.shopAddress);
  if (s.shopPhone) d.line(`Ph: ${s.shopPhone}`);
  d.align("left").rule("=");
}

/**
 * 80mm customer receipt — one compact slip.
 * Totals: Total (subtotal) → Discount → line → TOTAL (net). No filters / next-change footer.
 */
export function receiptEscPos(inv: FullInvoice, s: Settings, width: number) {
  const d = new Doc(width);
  header(d, s);

  const dt = new Date(inv.createdAt);
  const when = `${formatDate(dt)} ${dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
  d.bold().pair(inv.invoiceNo, when).bold(false);
  if (inv.customerName || inv.customerPhone) d.pair(inv.customerName ?? "", inv.customerPhone ?? "");
  if (inv.vehicleNumber)
    d.bold().pair(`${inv.vehicleNumber}${inv.vehicleModel ? ` (${inv.vehicleModel})` : ""}`, inv.workerName ? `By: ${inv.workerName}` : "").bold(false);
  else if (inv.workerName) d.line(`By: ${inv.workerName}`);
  if (inv.presentKm != null) d.pair("KM Reading", `${formatNum(inv.presentKm)} KM`);
  d.rule();

  for (const it of inv.items) {
    const qty = `${formatNum(it.quantity, 3)}${it.unit === "L" ? " L" : ""}`;
    const right = `${qty} x ${money(it.unitPrice)} = ${money(it.total)}`;
    // name + numbers on one line when it fits, else name then numbers
    if (it.name.length + right.length + 1 <= d.cols) d.pair(it.name, right);
    else d.line(it.name).pair("", right);
  }
  d.rule();

  if (inv.discount > 0) {
    // Total first, discount under it, a line, then the final TOTAL
    d.pair("Total", formatRs(inv.subtotal));
    d.pair("Discount", `- ${formatRs(inv.discount)}`);
    d.rule();
  }
  d.bold().size(1, 2).pair("TOTAL", formatRs(inv.total)).size(1, 1).bold(false);
  // Fully paid → no "Paid" line (TOTAL says it all); only show Paid/Remaining for udhaar bills
  if (inv.remaining > 0) d.pair("Paid", formatRs(inv.paidAmount));
  if (inv.remaining > 0)
    d.bold().pair(`Remaining${inv.dueDate ? ` (due ${formatDate(inv.dueDate)})` : ""}`, formatRs(inv.remaining)).bold(false);
  const oldPaid = inv.payments.reduce((sum, p) => sum + p.amount, 0);
  if (oldPaid > 0) d.pair("Old balance paid", formatRs(oldPaid));
  if (inv.customer && inv.customer.balance > 0) d.bold().pair("Total Khata Due", formatRs(inv.customer.balance)).bold(false);
  d.rule("=");
  if (s.receiptFooter) d.align("center").line(s.receiptFooter).align("left");
  return d.cut().buffer();
}

/** Gear / indicator service-reminder tag. */
export function tagEscPos(inv: FullInvoice, s: Settings, width: number) {
  const d = new Doc(width);
  const oils = inv.items.filter((i) => i.productType === "OIL");
  const f = invoiceFilters(inv);
  const box = (on: boolean, label: string) => d.line(`  [${on ? "✓" : " "}]  ${label}`);

  shopTitle(d, s.shopName);
  d.bold().line("OIL CHANGE REMINDER").bold(false).align("left").rule("=");

  d.bold().size(1, 2).kv("Vehicle #", inv.vehicleNumber ?? "-", 11).size(1, 1).bold(false);
  d.kv("Date", formatDate(inv.createdAt), 11);
  d.kv("Oil", oils.map((o) => o.name).join(" + ") || "-", 11);
  d.kv("Qty (L)", oils.length ? formatNum(oils.reduce((t, o) => t + o.quantity, 0), 2) : "-", 11);
  d.kv("Present KM", inv.presentKm != null ? formatNum(inv.presentKm) : "-", 11);
  d.bold().size(1, 2).kv("Next KM", inv.nextKm != null ? formatNum(inv.nextKm) : "-", 11).size(1, 1).bold(false);
  d.rule();
  d.bold();
  box(f.oil, "Oil Filter");
  box(f.air, "Air Filter");
  box(f.ac, "AC Filter");
  d.bold(false).rule("=");
  if (s.shopPhone) d.align("center").line(s.shopPhone).align("left");
  return d.cut().buffer();
}

// ---------------------------------------------------------------------------
// Expenses: per-item parchi (e.g. chai slip) and settlement bill (chai hisaab)
// ---------------------------------------------------------------------------

type ExpenseRow = Expense;
export const parchiNo = (id: number) => `P-${String(id).padStart(5, "0")}`;
const timeOf = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: true });
const qtyText = (e: ExpenseRow) => (e.quantity && e.unitPrice ? `${formatNum(e.quantity)} x ${money(e.unitPrice)}` : "");

/** One parchi for one expense entry — e.g. "CHAI PARCHI: 3 x 50 = Rs 150, UNPAID". */
export function expenseSlipEscPos(e: ExpenseRow, s: Settings, width: number) {
  const d = new Doc(width);
  header(d, s);
  d.align("center").bold().size(1, 2).line(`${e.category.toUpperCase()} PARCHI`).size(1, 1).bold(false).align("left");
  d.rule();
  d.bold().pair(parchiNo(e.id), `${formatDate(e.date)} ${timeOf(e.createdAt)}`).bold(false);
  if (e.paidTo) d.pair("Kis ko:", e.paidTo);
  d.rule();
  d.pair(e.category, qtyText(e) || "-");
  d.bold().size(1, 2).pair("TOTAL", formatRs(e.amount)).size(1, 1).bold(false);
  if (e.note) d.line(`Note: ${e.note}`);
  d.rule();
  d.align("center").bold();
  if (e.isPaid) d.line(`PAID (${e.method})`);
  else d.size(1, 2).line("UNPAID").size(1, 1).bold(false).line("Hisaab mein jama - parchi sambhal kar rakhein");
  d.bold(false).align("left").feed(2).line("Sign: ______________________");
  return d.cut().buffer();
}

/** Settlement bill listing every parchi in the hisaab (e.g. all chai of the week) with total. */
export function expenseBillEscPos(rows: ExpenseRow[], s: Settings, width: number) {
  const d = new Doc(width);
  header(d, s);
  const cat = rows.every((r) => r.category === rows[0]?.category) ? rows[0]?.category ?? "Kharcha" : "Kharcha";
  d.align("center").bold().size(1, 2).line(`${cat.toUpperCase()} HISAAB`).size(1, 1).bold(false).align("left");
  const paidTo = rows.find((r) => r.paidTo)?.paidTo;
  if (paidTo) d.pair("Kis ko:", paidTo);
  if (rows.length) {
    const from = rows[0].date, to = rows[rows.length - 1].date;
    d.pair("Muddat:", from.toDateString() === to.toDateString() ? formatDate(from) : `${formatDate(from)} - ${formatDate(to)}`);
  }
  d.rule();
  d.bold().pair("Tareekh   Parchi", "Ginti     Raqam").bold(false).rule();
  let qty = 0, total = 0;
  for (const r of rows) {
    qty += r.quantity ?? 0;
    total += r.amount;
    const left = `${formatDate(r.date).slice(0, 6).padEnd(9)} ${parchiNo(r.id)}`;
    const right = `${(r.quantity ? formatNum(r.quantity) : "-").padStart(5)} ${money(r.amount).padStart(9)}`;
    d.pair(left, right);
  }
  d.rule();
  d.pair("Parchiyan", String(rows.length));
  if (qty) d.pair(`Kul ${cat.toLowerCase()}`, formatNum(qty));
  d.bold().size(1, 2).pair("TOTAL", formatRs(total)).size(1, 1).bold(false);
  d.rule();
  const allPaid = rows.length > 0 && rows.every((r) => r.isPaid);
  d.align("center").bold();
  if (allPaid) {
    const paidAt = rows.reduce<Date | null>((m, r) => (r.paidAt && (!m || r.paidAt > m) ? r.paidAt : m), null);
    d.size(1, 2).line("PAID").size(1, 1).line(`${rows[0].method}${paidAt ? ` - ${formatDateTime(paidAt)}` : ""}`);
  } else d.size(1, 2).line("UNPAID").size(1, 1);
  d.bold(false).align("left").feed(2).line("Sign: ______________________");
  return d.cut().buffer();
}

export function testEscPos(s: Settings, width: number, printer: string) {
  const d = new Doc(width);
  header(d, s);
  d.align("center").bold().line("TEST PRINT").bold(false).align("left");
  d.kv("Printer", printer);
  d.kv("Width", `${width} characters`);
  d.kv("Time", formatDateTime(new Date()));
  d.rule();
  d.line("1234567890".repeat(Math.ceil(width / 10)).slice(0, width));
  d.pair("Left", "Right");
  d.line("  [✓]  Check mark");
  d.rule("=");
  return d.cut().buffer();
}
