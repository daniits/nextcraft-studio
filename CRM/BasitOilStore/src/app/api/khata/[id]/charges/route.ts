import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { customerChargeSchema } from "@/lib/schemas";
import { entryDate, round2 } from "@/lib/utils";

/** Udhaar written into the customer khata by hand ("Naam"), without a POS bill. */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = await idParam(params);
  const { billNo, amount, paid, note, date } = await parseBody(req, customerChargeSchema);
  const charge = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.findUnique({ where: { id } });
    if (!c) throw new ApiError(404, "Customer not found");
    const balance = round2(c.balance + amount - paid);
    await tx.customer.update({ where: { id }, data: { balance, khata: true, ...(balance <= 0 ? { udhaarDueDate: null } : {}) } });
    return tx.customerCharge.create({
      data: { customerId: id, billNo, amount: round2(amount), paid: round2(paid), note, date: entryDate(date) },
    });
  });
  return ok(charge, { status: 201 });
});
