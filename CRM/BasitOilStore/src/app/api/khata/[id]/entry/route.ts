import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody, searchParam } from "@/lib/server/api";
import { khataEntryEditSchema } from "@/lib/schemas";
import { editedDate, round2 } from "@/lib/utils";

/**
 * Delete a wrong hand-written khata entry and undo its effect on the balance.
 *   DELETE /api/khata/:id/entry?kind=CHARGE|PAYMENT&entryId=N
 * POS bills (and payments taken inside a POS checkout) can't be deleted here.
 */
export const DELETE = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const customerId = await idParam(params);
  const kind = searchParam(req, "kind");
  const entryId = Number(searchParam(req, "entryId"));
  if (!Number.isInteger(entryId) || entryId <= 0) throw new ApiError(400, "Invalid entry");

  await prisma.$transaction(async (tx) => {
    const c = await tx.customer.findUnique({ where: { id: customerId } });
    if (!c) throw new ApiError(404, "Customer not found");
    let undo: number;
    if (kind === "CHARGE") {
      const ch = await tx.customerCharge.findUnique({ where: { id: entryId } });
      if (!ch || ch.customerId !== customerId) throw new ApiError(404, "Entry not found");
      undo = -(ch.amount - ch.paid);
      await tx.customerCharge.delete({ where: { id: entryId } });
    } else if (kind === "PAYMENT") {
      const p = await tx.customerPayment.findUnique({ where: { id: entryId } });
      if (!p || p.customerId !== customerId) throw new ApiError(404, "Entry not found");
      if (p.invoiceId) throw new ApiError(400, "Yeh payment POS bill ke saath li gayi thi: bill se theek karein");
      undo = p.amount;
      await tx.customerPayment.delete({ where: { id: entryId } });
    } else {
      throw new ApiError(400, "POS bill yahan se delete nahi hota");
    }
    const balance = round2(c.balance + undo);
    await tx.customer.update({ where: { id: customerId }, data: { balance, ...(balance <= 0 ? { udhaarDueDate: null } : {}) } });
  });
  return ok({ deleted: true });
});

/**
 * Edit a hand-written khata entry and fix the balance by the difference.
 *   PATCH /api/khata/:id/entry?kind=CHARGE|PAYMENT&entryId=N
 *   CHARGE: amount, paid, bill no, note, date · PAYMENT: amount, method, note, date
 */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const customerId = await idParam(params);
  const kind = searchParam(req, "kind");
  const entryId = Number(searchParam(req, "entryId"));
  if (!Number.isInteger(entryId) || entryId <= 0) throw new ApiError(400, "Invalid entry");
  const b = await parseBody(req, khataEntryEditSchema);

  const out = await prisma.$transaction(async (tx) => {
    const c = await tx.customer.findUnique({ where: { id: customerId } });
    if (!c) throw new ApiError(404, "Customer not found");
    let change: number;
    let row: unknown;
    if (kind === "CHARGE") {
      const ch = await tx.customerCharge.findUnique({ where: { id: entryId } });
      if (!ch || ch.customerId !== customerId) throw new ApiError(404, "Entry not found");
      const amount = b.amount !== undefined ? round2(b.amount) : ch.amount;
      const paid = b.paid !== undefined ? round2(b.paid) : ch.paid;
      if (paid > amount) throw new ApiError(400, "Usi waqt liye udhaar se zyada nahi ho sakte");
      change = round2(amount - paid - (ch.amount - ch.paid));
      row = await tx.customerCharge.update({
        where: { id: entryId },
        data: {
          amount,
          paid,
          ...(b.billNo !== undefined ? { billNo: b.billNo } : {}),
          ...(b.note !== undefined ? { note: b.note } : {}),
          date: editedDate(b.date, ch.date),
        },
      });
    } else if (kind === "PAYMENT") {
      const p = await tx.customerPayment.findUnique({ where: { id: entryId } });
      if (!p || p.customerId !== customerId) throw new ApiError(404, "Entry not found");
      if (p.invoiceId) throw new ApiError(400, "Yeh payment POS bill ke saath li gayi thi: bill se theek karein");
      const amount = b.amount !== undefined ? round2(b.amount) : p.amount;
      change = round2(p.amount - amount);
      row = await tx.customerPayment.update({
        where: { id: entryId },
        data: {
          amount,
          ...(b.method ? { method: b.method } : {}),
          ...(b.note !== undefined ? { note: b.note } : {}),
          createdAt: editedDate(b.date, p.createdAt),
        },
      });
    } else {
      throw new ApiError(400, "POS bill yahan se edit nahi hota");
    }
    const balance = round2(c.balance + change);
    await tx.customer.update({ where: { id: customerId }, data: { balance, ...(balance <= 0 ? { udhaarDueDate: null } : {}) } });
    return row;
  });
  return ok(out);
});
