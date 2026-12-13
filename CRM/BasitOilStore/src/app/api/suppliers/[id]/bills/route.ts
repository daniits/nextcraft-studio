import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { supplierBillSchema } from "@/lib/schemas";
import { dayDate, round2 } from "@/lib/utils";

/**
 * Supplier bill written straight into the khata ("Naam"), without a stock-in —
 * e.g. entries copied from the old register or an opening balance.
 * Balance increases by (bill − paid on the spot).
 */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = await idParam(params);
  const { billNo, amount, paid, note, date } = await parseBody(req, supplierBillSchema);
  const txn = await prisma.$transaction(async (tx) => {
    const s = await tx.supplier.findUnique({ where: { id } });
    if (!s) throw new ApiError(404, "Supplier not found");
    const totalBill = round2(amount);
    const paidAmount = round2(paid);
    const delta = round2(totalBill - paidAmount);
    const balanceAfter = round2(s.balance + delta);
    await tx.supplier.update({ where: { id }, data: { balance: balanceAfter } });
    return tx.supplierTransaction.create({
      data: { supplierId: id, type: "PURCHASE", billNo, totalBill, paidAmount, balanceDelta: delta, balanceAfter, note, date: dayDate(date) },
    });
  });
  return ok(txn, { status: 201 });
});
