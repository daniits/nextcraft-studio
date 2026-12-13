import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { supplierPaymentSchema } from "@/lib/schemas";
import { dayDate, round2 } from "@/lib/utils";

/** Repay a supplier (reduces the remaining balance we owe). */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = await idParam(params);
  const { amount, note, date } = await parseBody(req, supplierPaymentSchema);
  const txn = await prisma.$transaction(async (tx) => {
    const s = await tx.supplier.findUnique({ where: { id } });
    if (!s) throw new ApiError(404, "Supplier not found");
    const balanceAfter = round2(s.balance - amount);
    await tx.supplier.update({ where: { id }, data: { balance: balanceAfter } });
    return tx.supplierTransaction.create({
      data: {
        supplierId: id,
        type: "PAYMENT",
        paidAmount: round2(amount),
        balanceDelta: -round2(amount),
        balanceAfter,
        note,
        date: dayDate(date),
      },
    });
  });
  return ok(txn, { status: 201 });
});
