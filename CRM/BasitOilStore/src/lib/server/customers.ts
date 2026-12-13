import "server-only";
import { prisma } from "./db";
import { ApiError } from "./api";
import { prettyPhone, round2 } from "@/lib/utils";

/**
 * Join two customers that are really the same person: everything of `fromId`
 * (bills, gaadiyan, payments, udhaar entries, balance) moves to `intoId`, then `fromId` is deleted.
 * The other customer's number is kept as second number (or in notes if there is already one).
 */
export async function mergeCustomers(fromId: number, intoId: number) {
  if (fromId === intoId) throw new ApiError(400, "Dono ek hi customer hain");
  return prisma.$transaction(async (tx) => {
    const a = await tx.customer.findUnique({ where: { id: fromId } });
    const b = await tx.customer.findUnique({ where: { id: intoId } });
    if (!a || !b) throw new ApiError(404, "Customer nahi mila");

    await tx.invoice.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });
    await tx.vehicle.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });
    await tx.customerPayment.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });
    await tx.customerCharge.updateMany({ where: { customerId: fromId }, data: { customerId: intoId } });

    // numbers: keep a's number(s) that b doesn't have yet
    const extra = [a.phone, a.phone2].filter((n): n is string => !!n && n !== b.phone && n !== b.phone2);
    const phone2 = b.phone2 ?? extra.shift() ?? null;
    const notes = [b.notes, a.notes, extra.length ? `Purana number: ${extra.map((n) => prettyPhone(n)).join(", ")}` : null]
      .filter(Boolean)
      .join("\n") || null;

    const balance = round2(a.balance + b.balance);
    const dues = [a.balance > 0 ? a.udhaarDueDate : null, b.balance > 0 ? b.udhaarDueDate : null].filter((d): d is Date => !!d);
    const udhaarDueDate = balance > 0 && dues.length ? new Date(Math.min(...dues.map((d) => d.getTime()))) : null;

    await tx.customer.delete({ where: { id: fromId } });
    return tx.customer.update({
      where: { id: intoId },
      data: {
        phone2,
        notes,
        address: b.address || a.address,
        balance,
        udhaarDueDate,
        khata: a.khata || b.khata,
        createdAt: a.createdAt < b.createdAt ? a.createdAt : b.createdAt,
      },
    });
  });
}
