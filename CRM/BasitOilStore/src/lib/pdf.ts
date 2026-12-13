/**
 * jsPDF builders — isomorphic (used on the server for WhatsApp invoice attachments
 * and in the browser for one-click PDF export of history / ledgers).
 */
import { jsPDF } from "jspdf";
import { formatDate, formatDateTime, formatNum, formatRs, normalizePhone, prettyPhone, splitPhones } from "./utils";

export interface ShopInfo {
  shopName: string;
  shopTagline?: string;
  shopAddress?: string;
  shopPhone?: string;
  receiptFooter?: string;
  /** shop logo as a PNG data URL (server adds it; optional) */
  logo?: string;
}

export interface PdfInvoiceItem {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  total: number;
}

export interface PdfInvoice {
  invoiceNo: string;
  createdAt: Date | string;
  customerName?: string | null;
  customerPhone?: string | null;
  vehicleNumber?: string | null;
  vehicleModel?: string | null;
  workerName?: string | null;
  presentKm?: number | null;
  nextKm?: number | null;
  nextServiceDate?: Date | string | null;
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  remaining: number;
  dueDate?: Date | string | null;
  items: PdfInvoiceItem[];
}

type Col = { header: string; width: number; align?: "left" | "right" };

const M = 12; // page margin (mm)

function header(doc: jsPDF, shop: ShopInfo, title: string) {
  const w = doc.internal.pageSize.getWidth();
  doc.setFillColor(30, 41, 84);
  doc.rect(0, 0, w, 24, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(shop.shopName || "BASIT OIL STORE", M, 11);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const sub = [shop.shopTagline, shop.shopAddress, shop.shopPhone].filter(Boolean).join("  |  ");
  if (sub) doc.text(sub, M, 18);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(title, w - M, 11, { align: "right" });
  doc.setTextColor(20, 20, 20);
  return 32;
}

function ensureSpace(doc: jsPDF, y: number, needed: number) {
  if (y + needed > doc.internal.pageSize.getHeight() - M) {
    doc.addPage();
    return M + 4;
  }
  return y;
}

function table(doc: jsPDF, y: number, cols: Col[], rows: string[][], opts: { zebra?: boolean } = {}) {
  const rowH = 7;
  const drawHead = (yy: number) => {
    doc.setFillColor(235, 238, 245);
    doc.rect(M, yy, cols.reduce((s, c) => s + c.width, 0), rowH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    let x = M;
    for (const c of cols) {
      doc.text(c.header, c.align === "right" ? x + c.width - 2 : x + 2, yy + 4.8, { align: c.align ?? "left" });
      x += c.width;
    }
    doc.setFont("helvetica", "normal");
    return yy + rowH;
  };
  y = drawHead(y);
  rows.forEach((r, i) => {
    const lines = r.map((cell, ci) => doc.splitTextToSize(cell ?? "", cols[ci].width - 4) as string[]);
    const h = Math.max(rowH, Math.max(...lines.map((l) => l.length)) * 4.2 + 2.8);
    if (y + h > doc.internal.pageSize.getHeight() - M) {
      doc.addPage();
      y = drawHead(M + 4);
    }
    if (opts.zebra !== false && i % 2 === 1) {
      doc.setFillColor(248, 249, 252);
      doc.rect(M, y, cols.reduce((s, c) => s + c.width, 0), h, "F");
    }
    let x = M;
    lines.forEach((l, ci) => {
      const c = cols[ci];
      doc.text(l, c.align === "right" ? x + c.width - 2 : x + 2, y + 4.8, { align: c.align ?? "left" });
      x += c.width;
    });
    y += h;
  });
  return y + 2;
}

function kv(doc: jsPDF, x: number, y: number, pairs: [string, string][], labelW = 28) {
  doc.setFontSize(9.5);
  for (const [k, v] of pairs) {
    doc.setFont("helvetica", "bold");
    doc.text(k, x, y);
    doc.setFont("helvetica", "normal");
    doc.text(v || "-", x + labelW, y);
    y += 5.2;
  }
  return y;
}

// ---------------------------------------------------------------------------

type RGB = [number, number, number];
const C = {
  navy: [15, 27, 52] as RGB,
  navy2: [30, 48, 92] as RGB,
  gold: [234, 160, 22] as RGB,
  ink: [28, 30, 36] as RGB,
  muted: [108, 114, 128] as RGB,
  line: [224, 228, 236] as RGB,
  soft: [245, 247, 251] as RGB,
  green: [21, 128, 61] as RGB,
  red: [200, 38, 38] as RGB,
  amberBg: [254, 243, 219] as RGB,
  amberInk: [146, 64, 14] as RGB,
};
const fill = (d: jsPDF, c: RGB) => d.setFillColor(c[0], c[1], c[2]);
const ink = (d: jsPDF, c: RGB) => d.setTextColor(c[0], c[1], c[2]);
const draw = (d: jsPDF, c: RGB) => d.setDrawColor(c[0], c[1], c[2]);
const font = (d: jsPDF, style: "normal" | "bold" | "italic", size: number, color: RGB = C.ink) => {
  d.setFont("helvetica", style);
  d.setFontSize(size);
  ink(d, color);
};

/** A5 invoice: dark header with the shop logo, customer + vehicle cards, item table, totals, PAID / UDHAAR stamp. */
export function buildInvoicePdf(inv: PdfInvoice, shop: ShopInfo): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const m = 10;
  const tw = W - 2 * m;

  // ---- header band (compact) ----
  const HB = 26;
  fill(doc, C.navy);
  doc.rect(0, 0, W, HB, "F");
  fill(doc, C.navy2);
  doc.circle(W - 6, -8, 20, "F");
  fill(doc, C.gold);
  doc.rect(0, HB, W, 1, "F");
  let textX = m;
  if (shop.logo) {
    try {
      // logo 248×212 → 22.2 × 19 mm, centred in the band
      doc.addImage(shop.logo, "PNG", m - 1, (HB - 19) / 2, 22.2, 19);
      textX = m + 24;
    } catch {
      /* no logo → name as text */
    }
  }
  const contact = [
    ...(shop.shopAddress ? (doc.splitTextToSize(shop.shopAddress, 46) as string[]).slice(0, 2) : []),
    shop.shopPhone ? `Ph: ${prettyPhone(normalizePhone(shop.shopPhone)) || shop.shopPhone}` : "",
  ].filter(Boolean);
  if (textX === m) {
    font(doc, "bold", 13, [255, 255, 255]);
    doc.text(shop.shopName || "BASIT OIL STORE", m, 10);
    if (shop.shopTagline) {
      font(doc, "bold", 7.5, C.gold);
      doc.text(shop.shopTagline, m, 14.5);
    }
    font(doc, "normal", 6.5, [196, 203, 216]);
    contact.forEach((l, i) => doc.text(l, m, 19 + i * 3.4));
  } else {
    // contact lines vertically centred next to the logo
    font(doc, "normal", 6.8, [196, 203, 216]);
    const top = HB / 2 - ((contact.length - 1) * 3.6) / 2 + 1;
    contact.forEach((l, i) => doc.text(l, textX, top + i * 3.6));
  }

  font(doc, "bold", 14, [255, 255, 255]);
  doc.text("INVOICE", W - m, 10.5, { align: "right" });
  font(doc, "bold", 8.5, C.gold);
  doc.text(inv.invoiceNo, W - m, 15.5, { align: "right" });
  font(doc, "normal", 6.8, [196, 203, 216]);
  doc.text(formatDateTime(inv.createdAt), W - m, 19.8, { align: "right" });

  // ---- customer + vehicle cards ----
  let y = HB + 7;
  const cw = (tw - 4) / 2;
  const card = (x: number, label: string) => {
    fill(doc, C.soft);
    draw(doc, C.line);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cw, 25, 2.5, 2.5, "FD");
    font(doc, "bold", 6.5, C.muted);
    doc.text(label, x + 4, y + 5.5);
  };
  card(m, "BILL TO");
  font(doc, "bold", 11.5);
  doc.text((doc.splitTextToSize(inv.customerName || "Walk-in customer", cw - 8) as string[])[0], m + 4, y + 12.5);
  font(doc, "normal", 8.5, C.muted);
  if (inv.customerPhone) {
    const phones = splitPhones(inv.customerPhone).filter((n): n is string => !!n).map((n) => prettyPhone(n)).join("  ·  ") || inv.customerPhone;
    doc.text((doc.splitTextToSize(phones, cw - 8) as string[]).slice(0, 2), m + 4, y + 18);
  }

  const vx = m + cw + 4;
  card(vx, "VEHICLE");
  if (inv.vehicleNumber) {
    font(doc, "bold", 10.5);
    const pw = Math.min(cw - 8, doc.getTextWidth(inv.vehicleNumber) + 7);
    fill(doc, [255, 255, 255]);
    draw(doc, C.ink);
    doc.setLineWidth(0.6);
    doc.roundedRect(vx + 4, y + 7.5, pw, 7, 1.2, 1.2, "FD");
    doc.text(inv.vehicleNumber, vx + 4 + pw / 2, y + 12.4, { align: "center" });
    font(doc, "normal", 8, C.muted);
    if (inv.vehicleModel) doc.text(inv.vehicleModel, vx + 4 + pw + 3, y + 12.4);
  } else {
    font(doc, "normal", 9, C.muted);
    doc.text("-", vx + 4, y + 12.5);
  }
  font(doc, "normal", 8, C.muted);
  if (inv.presentKm != null || inv.nextKm != null)
    doc.text(`KM ${inv.presentKm != null ? formatNum(inv.presentKm) : "-"}   >   Next ${inv.nextKm != null ? formatNum(inv.nextKm) : "-"}`, vx + 4, y + 20.5);
  y += 31;

  // ---- items ----
  const cols: Col[] = [
    { header: "#", width: 8 },
    { header: "ITEM", width: tw - 8 - 20 - 22 - 24 },
    { header: "QTY", width: 20, align: "right" },
    { header: "RATE", width: 22, align: "right" },
    { header: "AMOUNT", width: 24, align: "right" },
  ];
  const head = (yy: number) => {
    fill(doc, C.navy);
    doc.roundedRect(m, yy, tw, 8, 1.5, 1.5, "F");
    font(doc, "bold", 7.5, [255, 255, 255]);
    let x = m;
    for (const c of cols) {
      doc.text(c.header, c.align === "right" ? x + c.width - 2.5 : x + 2.5, yy + 5.3, { align: c.align ?? "left" });
      x += c.width;
    }
    return yy + 8;
  };
  y = head(y);
  inv.items.forEach((it, i) => {
    const cells = [
      String(i + 1),
      it.name,
      `${formatNum(it.quantity, 3)} ${it.unit}`,
      formatRs(it.unitPrice, { prefix: false }),
      formatRs(it.total, { prefix: false }),
    ];
    font(doc, "normal", 8.8);
    const lines = cells.map((c, ci) => doc.splitTextToSize(c, cols[ci].width - 5) as string[]);
    const h = Math.max(8, Math.max(...lines.map((l) => l.length)) * 4 + 4);
    if (y + h > H - 40) {
      doc.addPage();
      y = head(m);
    }
    if (i % 2 === 1) {
      fill(doc, C.soft);
      doc.rect(m, y, tw, h, "F");
    }
    let x = m;
    lines.forEach((l, ci) => {
      const c = cols[ci];
      font(doc, ci === 4 || ci === 1 ? "bold" : "normal", 8.8, ci === 0 ? C.muted : C.ink);
      doc.text(l, c.align === "right" ? x + c.width - 2.5 : x + 2.5, y + 5.3, { align: c.align ?? "left" });
      x += c.width;
    });
    draw(doc, C.line);
    doc.setLineWidth(0.2);
    doc.line(m, y + h, m + tw, y + h);
    y += h;
  });

  // ---- totals + stamp ----
  y += 5;
  if (y + 48 > H - 18) {
    doc.addPage();
    y = m + 4;
  }
  const bx = W - m - 64;
  const row = (label: string, value: string, opts: { bold?: boolean; color?: RGB } = {}) => {
    font(doc, opts.bold ? "bold" : "normal", 9, opts.color ?? C.muted);
    doc.text(label, bx + 3, y);
    font(doc, opts.bold ? "bold" : "normal", 9, opts.color ?? C.ink);
    doc.text(value, W - m - 3, y, { align: "right" });
    y += 5.5;
  };
  const top = y;
  row("Subtotal", formatRs(inv.subtotal));
  if (inv.discount) row("Discount", `- ${formatRs(inv.discount)}`, { color: C.green });
  fill(doc, C.navy);
  doc.roundedRect(bx, y - 3.6, 64, 9, 1.8, 1.8, "F");
  font(doc, "bold", 9, [255, 255, 255]);
  doc.text("TOTAL", bx + 3, y + 2.2);
  font(doc, "bold", 12, [255, 255, 255]);
  doc.text(formatRs(inv.total), W - m - 3, y + 2.4, { align: "right" });
  y += 11;
  row("Paid", formatRs(inv.paidAmount));
  if (inv.remaining > 0) {
    row("Remaining", formatRs(inv.remaining), { bold: true, color: C.red });
    if (inv.dueDate) row("Due date", formatDate(inv.dueDate));
  }

  // stamp on the left of the totals
  const paid = inv.remaining <= 0;
  const sc: RGB = paid ? C.green : C.red;
  draw(doc, sc);
  doc.setLineWidth(0.9);
  doc.roundedRect(m + 4, top + 1, 46, 17, 2.5, 2.5, "S");
  doc.setLineWidth(0.3);
  doc.roundedRect(m + 5.2, top + 2.2, 43.6, 14.6, 2, 2, "S");
  font(doc, "bold", paid ? 18 : 14, sc);
  doc.text(paid ? "PAID" : "UDHAAR", m + 27, top + (paid ? 12.2 : 10), { align: "center" });
  if (!paid) {
    font(doc, "bold", 8, sc);
    doc.text(formatRs(inv.remaining), m + 27, top + 15, { align: "center" });
  }
  y = Math.max(y, top + 22) + 3;

  // ---- next oil change ----
  if (inv.nextKm) {
    fill(doc, C.amberBg);
    doc.roundedRect(m, y, tw, 13, 2.5, 2.5, "F");
    fill(doc, C.gold);
    doc.roundedRect(m, y, 2.2, 13, 1, 1, "F");
    font(doc, "bold", 7, C.amberInk);
    doc.text("NEXT OIL CHANGE", m + 6, y + 5);
    font(doc, "bold", 13, C.amberInk);
    doc.text(`${formatNum(inv.nextKm)} KM`, m + 6, y + 10.6);
    if (inv.workerName) {
      font(doc, "normal", 7.5, C.amberInk);
      doc.text("Serviced by", W - m - 4, y + 5, { align: "right" });
      font(doc, "bold", 9.5, C.amberInk);
      doc.text(inv.workerName, W - m - 4, y + 10.4, { align: "right" });
    }
    y += 17;
  } else if (inv.workerName) {
    font(doc, "normal", 8.5, C.muted);
    doc.text(`Serviced by: ${inv.workerName}`, m, y + 3);
    y += 8;
  }

  // ---- footer (on the last page) ----
  fill(doc, C.navy);
  doc.rect(0, H - 13, W, 13, "F");
  fill(doc, C.gold);
  doc.rect(0, H - 13, W, 0.8, "F");
  font(doc, "italic", 8.5, [255, 255, 255]);
  doc.text(shop.receiptFooter || "Thank you for your visit!", W / 2, H - 7, { align: "center" });
  font(doc, "normal", 6.5, [176, 184, 200]);
  doc.text([shop.shopName && shop.shopTagline ? `${shop.shopName} ${shop.shopTagline}` : shop.shopName, shop.shopPhone ? prettyPhone(normalizePhone(shop.shopPhone)) || shop.shopPhone : ""].filter(Boolean).join("  ·  "), W / 2, H - 3, { align: "center" });
  return doc;
}

export interface PdfVehicleHistory {
  number: string;
  model?: string | null;
  customer?: { name: string; phone?: string | null } | null;
  lastKm?: number | null;
  nextKm?: number | null;
  nextServiceDate?: Date | string | null;
  invoices: PdfInvoice[];
}

export function buildVehicleHistoryPdf(v: PdfVehicleHistory, shop: ShopInfo): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  let y = header(doc, shop, "VEHICLE SERVICE HISTORY");
  y = kv(doc, M, y, [
    ["Vehicle #", v.number],
    ["Model", v.model ?? "-"],
    ["Owner", v.customer ? `${v.customer.name}${v.customer.phone ? `  (${v.customer.phone})` : ""}` : "-"],
    ["Next due", `${v.nextKm ? `${formatNum(v.nextKm)} KM` : "-"}  /  ${formatDate(v.nextServiceDate)}`],
    ["Total visits", String(v.invoices.length)],
  ]);
  y += 2;
  const tw = w - 2 * M;
  y = table(
    doc,
    y,
    [
      { header: "Date", width: tw * 0.13 },
      { header: "Invoice", width: tw * 0.13 },
      { header: "KM / Next", width: tw * 0.15 },
      { header: "Items", width: tw * 0.37 },
      { header: "Total", width: tw * 0.11, align: "right" },
      { header: "Due", width: tw * 0.11, align: "right" },
    ],
    v.invoices.map((inv) => [
      formatDate(inv.createdAt),
      inv.invoiceNo,
      `${inv.presentKm != null ? formatNum(inv.presentKm) : "-"} / ${inv.nextKm != null ? formatNum(inv.nextKm) : "-"}`,
      inv.items.map((i) => `${i.name} (${formatNum(i.quantity, 3)}${i.unit === "L" ? "L" : ""})`).join(", "),
      formatRs(inv.total, { prefix: false }),
      formatRs(inv.remaining, { prefix: false }),
    ]),
  );
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(`Generated ${formatDateTime(new Date())}`, M, ensureSpace(doc, y, 8) + 4);
  return doc;
}

export interface PdfLedgerRow {
  date: Date | string;
  description: string;
  debit: number; // increases what the party owes
  credit: number; // payments
  balance: number;
}

export function buildLedgerPdf(
  party: { title: string; name: string; phone?: string | null; balance: number; balanceLabel: string },
  rows: PdfLedgerRow[],
  shop: ShopInfo,
  opts: { debitLabel?: string; creditLabel?: string; balanceColLabel?: string; showTotals?: boolean; extra?: [string, string][] } = {},
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w = doc.internal.pageSize.getWidth();
  let y = header(doc, shop, party.title);
  y = kv(doc, M, y, [
    ["Name", party.name],
    ["Phone", party.phone ?? "-"],
    ...(opts.extra ?? []),
    [party.balanceLabel, formatRs(party.balance)],
  ], 34);
  y += 2;
  const tw = w - 2 * M;
  const body = rows.map((r) => [
    formatDate(r.date),
    r.description,
    r.debit ? formatRs(r.debit, { prefix: false }) : "",
    r.credit ? formatRs(r.credit, { prefix: false }) : "",
    formatRs(r.balance, { prefix: false }),
  ]);
  if (opts.showTotals && rows.length) {
    const sum = (k: "debit" | "credit") => rows.reduce((s, r) => s + (r[k] || 0), 0);
    body.push(["", "TOTAL", formatRs(sum("debit"), { prefix: false }), formatRs(sum("credit"), { prefix: false }), formatRs(rows[rows.length - 1].balance, { prefix: false })]);
  }
  y = table(
    doc,
    y,
    [
      { header: "Date", width: tw * 0.15 },
      { header: "Description", width: tw * 0.4 },
      { header: opts.debitLabel ?? "Debit", width: tw * 0.15, align: "right" },
      { header: opts.creditLabel ?? "Credit", width: tw * 0.15, align: "right" },
      { header: opts.balanceColLabel ?? "Balance", width: tw * 0.15, align: "right" },
    ],
    body,
  );
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(`Generated ${formatDateTime(new Date())}`, M, ensureSpace(doc, y, 8) + 4);
  return doc;
}
