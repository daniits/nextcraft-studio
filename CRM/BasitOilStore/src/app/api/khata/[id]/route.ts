import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok } from "@/lib/server/api";
import { formatNum, formatRs, round2 } from "@/lib/utils";

type KhataKind = "INVOICE" | "CHARGE" | "PAYMENT";
type KhataRow = {
  key: string;
  kind: KhataKind;
  id: number;
  date: Date;
  billNo: string | null;
  detail: string;
  /** udhaar / goods given (customer owes more) */
  naam: number;
  /** money received */
  jama: number;
  /** running total after this entry (+ = customer has to pay, − = extra received) */
  total: number;
  deletable: boolean;
  invoiceId?: number;
  /** raw values to fill the edit form (hand-written entries only) */
  edit?: { amount: number; paid: number; note: string | null; method?: string };
};

/**
 * Customer khata in register form (oldest first): POS bills that left udhaar, udhaar written by hand,
 * and payments received. Fully-paid POS bills don't touch the khata and are not listed.
 */
export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = await idParam(params);
  const c = await prisma.customer.findUnique({
    where: { id },
    include: {
      vehicles: { select: { id: true, number: true, model: true } },
      invoices: {
        where: { remaining: { gt: 0 } },
        select: { id: true, invoiceNo: true, total: true, remaining: true, createdAt: true, vehicleNumber: true, items: { select: { name: true, quantity: true, unit: true } } },
      },
      payments: true,
      charges: true,
    },
  });
  if (!c) throw new ApiError(404, "Customer not found");

  type Ev = Omit<KhataRow, "total"> & { delta: number };
  const events: Ev[] = [
    ...c.invoices.map((i) => ({
      key: `I${i.id}`,
      kind: "INVOICE" as const,
      id: i.id,
      invoiceId: i.id,
      date: i.createdAt,
      billNo: i.invoiceNo,
      detail: `POS bill${i.vehicleNumber ? ` (${i.vehicleNumber})` : ""}: ${i.items.map((it) => `${it.name}${it.unit === "L" ? ` ${formatNum(it.quantity, 2)}L` : it.quantity !== 1 ? ` ×${formatNum(it.quantity, 2)}` : ""}`).join(", ")}`,
      naam: i.total,
      jama: round2(i.total - i.remaining),
      delta: i.remaining,
      deletable: false,
    })),
    ...c.charges.map((ch) => ({
      key: `C${ch.id}`,
      kind: "CHARGE" as const,
      id: ch.id,
      date: ch.date,
      billNo: ch.billNo,
      detail: [ch.note || "Udhaar / Maal diya", ch.paid > 0 ? `(${formatRs(ch.paid)} usi waqt liye)` : ""].filter(Boolean).join(" "),
      naam: ch.amount,
      jama: ch.paid,
      delta: round2(ch.amount - ch.paid),
      deletable: true,
      edit: { amount: ch.amount, paid: ch.paid, note: ch.note },
    })),
    ...c.payments.map((p) => ({
      key: `P${p.id}`,
      kind: "PAYMENT" as const,
      id: p.id,
      date: p.createdAt,
      billNo: null,
      detail: `Payment li (${p.method})${p.note ? `: ${p.note}` : ""}`,
      naam: 0,
      jama: p.amount,
      delta: -p.amount,
      // payments made inside a POS checkout belong to that bill
      deletable: !p.invoiceId,
      edit: p.invoiceId ? undefined : { amount: p.amount, paid: 0, note: p.note, method: p.method },
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime() || a.key.localeCompare(b.key));

  // start from whatever existed before the first entry so the last row always equals the real balance
  let total = round2(c.balance - events.reduce((s, e) => s + e.delta, 0));
  const rows: KhataRow[] = events.map(({ delta, ...e }) => ({ ...e, total: (total = round2(total + delta)) }));
  const totalNaam = round2(rows.reduce((s, r) => s + r.naam, 0));
  const totalJama = round2(rows.reduce((s, r) => s + r.jama, 0));

  const { invoices: _i, payments: _p, charges: _c, ...customer } = c;
  void _i; void _p; void _c;
  return ok({ customer, rows, totalNaam, totalJama });
});
