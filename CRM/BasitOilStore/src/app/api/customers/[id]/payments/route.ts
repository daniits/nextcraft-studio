import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { customerPaymentSchema } from "@/lib/schemas";
import { entryDate, round2 } from "@/lib/utils";

/**
 * Khata repayment (partial or full) against the customer's remaining balance.
 * allowAdvance (khata page): more than the balance may be taken; the balance then goes minus.
 */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = await idParam(params);
  const { amount, method, note, date, allowAdvance } = await parseBody(req, customerPaymentSchema);
  const payment = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.findUnique({ where: { id } });
    if (!c) throw new ApiError(404, "Customer not found");
    if (!allowAdvance && amount > c.balance + 0.001)
      throw new ApiError(400, `Amount exceeds remaining balance (Rs. ${round2(c.balance)})`);
    const balanceAfter = round2(c.balance - amount);
    await tx.customer.update({
      where: { id },
      data: { balance: balanceAfter, khata: true, ...(balanceAfter <= 0 ? { udhaarDueDate: null } : {}) },
    });
    return tx.customerPayment.create({
      data: { customerId: id, amount: round2(amount), method, note, balanceAfter, createdAt: entryDate(date) },
    });
  });
  return ok(payment, { status: 201 });
});
