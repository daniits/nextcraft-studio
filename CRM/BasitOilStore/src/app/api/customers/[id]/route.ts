import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { formatDate, formatRs, round2, splitPhones } from "@/lib/utils";

type Ctx = { params: Promise<{ id: string }> };

/** Customer profile + vehicles + invoices + payments + computed khata ledger (oldest first). */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      vehicles: { orderBy: { lastServiceDate: "desc" } },
      invoices: { orderBy: { createdAt: "desc" }, include: { items: true } },
      payments: { orderBy: { createdAt: "desc" } },
      charges: true,
    },
  });
  if (!customer) throw new ApiError(404, "Customer not found");

  type Row = { date: Date; description: string; debit: number; credit: number; balance: number; ref?: string };
  const events: Omit<Row, "balance">[] = [
    ...customer.invoices
      .filter((i) => i.remaining > 0)
      .map((i) => ({
        date: i.createdAt,
        description: `${i.invoiceNo}${i.vehicleNumber ? ` (${i.vehicleNumber})` : ""} — bill ${formatRs(i.total)}, paid ${formatRs(i.paidAmount)}${i.dueDate ? `, due ${formatDate(i.dueDate)}` : ""}`,
        debit: i.remaining,
        credit: 0,
        ref: i.invoiceNo,
      })),
    ...customer.charges.map((ch) => ({
      date: ch.date,
      description: `Udhaar (khata)${ch.billNo ? ` #${ch.billNo}` : ""}${ch.note ? ` — ${ch.note}` : ""}${ch.paid > 0 ? `, paid ${formatRs(ch.paid)}` : ""}`,
      debit: round2(ch.amount - ch.paid),
      credit: 0,
    })),
    ...customer.payments.map((p) => ({
      date: p.createdAt,
      description: `Payment received (${p.method})${p.note ? ` — ${p.note}` : ""}`,
      debit: 0,
      credit: p.amount,
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());

  let bal = round2(customer.balance - events.reduce((s, e) => s + e.debit - e.credit, 0));
  const ledger: Row[] = events.map((e) => ({ ...e, balance: (bal = round2(bal + e.debit - e.credit)) }));
  return ok({ ...customer, ledger });
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const data = await parseBody(
    req,
    z.object({ name: z.string().trim().min(1).max(150), phone: z.string().optional().nullable(), address: z.string().optional().nullable(), notes: z.string().optional().nullable() }),
  );
  const [phone, phone2] = splitPhones(data.phone);
  if (phone) {
    // number already belongs to another customer → the screen offers to join the two (see /merge)
    const other = await prisma.customer.findUnique({ where: { phone } });
    if (other && other.id !== id) throw new ApiError(409, `PHONE_TAKEN|${other.id}|${other.name}|${phone}`);
  }
  return ok(await prisma.customer.update({ where: { id }, data: { ...data, phone, phone2 } }));
});

/**
 * Delete a customer with their khata (payments, udhaar entries). Old bills and vehicles stay in
 * history under the name printed on them.
 */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  if (!(await prisma.customer.findUnique({ where: { id } }))) throw new ApiError(404, "Customer not found");
  await prisma.customer.delete({ where: { id } });
  return ok({ deleted: true });
});
