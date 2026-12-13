import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { khataEntryEditSchema } from "@/lib/schemas";
import { editedDate, round2 } from "@/lib/utils";

type Ctx = { params: Promise<{ id: string; txnId: string }> };

/**
 * Delete a wrong khata entry (payment or bill entered by hand) and undo its effect on the balance.
 * Entries linked to stock (stock-in / return) must be corrected from Inventory instead.
 */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const { id, txnId } = await params;
  const supplierId = await idParam(Promise.resolve({ id }));
  const tid = await idParam(Promise.resolve({ id: txnId }));
  await prisma.$transaction(async (tx) => {
    const t = await tx.supplierTransaction.findUnique({ where: { id: tid }, include: { _count: { select: { stockMovements: true } } } });
    if (!t || t.supplierId !== supplierId) throw new ApiError(404, "Entry not found");
    if (t._count.stockMovements > 0) throw new ApiError(400, "Yeh entry stock se judi hai — Inventory se theek karein");
    const s = await tx.supplier.findUniqueOrThrow({ where: { id: supplierId } });
    await tx.supplier.update({ where: { id: supplierId }, data: { balance: round2(s.balance - t.balanceDelta) } });
    await tx.supplierTransaction.delete({ where: { id: tid } });
  });
  return ok({ deleted: true });
});

/**
 * Edit a khata entry and fix the balance by the difference.
 *   PAYMENT: amount, note, date
 *   PURCHASE by hand: amount (bill), paid, bill no, note, date
 *   PURCHASE from Stock In: paid, bill no, note, date (bill amount comes from the stock)
 *   RETURN: note, date
 */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { id, txnId } = await params;
  const supplierId = await idParam(Promise.resolve({ id }));
  const tid = await idParam(Promise.resolve({ id: txnId }));
  const b = await parseBody(req, khataEntryEditSchema);
  const txn = await prisma.$transaction(async (tx) => {
    const t = await tx.supplierTransaction.findUnique({ where: { id: tid }, include: { _count: { select: { stockMovements: true } } } });
    if (!t || t.supplierId !== supplierId) throw new ApiError(404, "Entry not found");
    const fromStock = t._count.stockMovements > 0;
    let totalBill = t.totalBill;
    let paidAmount = t.paidAmount;
    if (t.type === "PAYMENT") {
      if (b.amount !== undefined) paidAmount = round2(b.amount);
    } else if (t.type === "PURCHASE") {
      if (b.amount !== undefined && !fromStock) totalBill = round2(b.amount);
      if (b.paid !== undefined) paidAmount = round2(b.paid);
      if (!fromStock && paidAmount > totalBill) throw new ApiError(400, "Usi waqt diye bill se zyada nahi ho sakte");
    }
    const delta =
      t.type === "PAYMENT" ? -paidAmount : t.type === "PURCHASE" ? round2(totalBill - paidAmount) : t.balanceDelta;
    const s = await tx.supplier.findUniqueOrThrow({ where: { id: supplierId } });
    const balance = round2(s.balance + delta - t.balanceDelta);
    await tx.supplier.update({ where: { id: supplierId }, data: { balance } });
    return tx.supplierTransaction.update({
      where: { id: tid },
      data: {
        totalBill,
        paidAmount,
        balanceDelta: delta,
        balanceAfter: balance,
        ...(b.billNo !== undefined ? { billNo: b.billNo } : {}),
        ...(b.note !== undefined ? { note: b.note } : {}),
        date: editedDate(b.date, t.date),
      },
    });
  });
  return ok(txn);
});
