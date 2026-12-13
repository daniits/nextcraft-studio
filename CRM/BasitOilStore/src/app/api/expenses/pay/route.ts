import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody } from "@/lib/server/api";
import { expensePaySchema } from "@/lib/schemas";
import { round2 } from "@/lib/utils";

/** Settle unpaid expenses (e.g. all of the chai wala's parchiyan): { ids, method } */
export const POST = handle(async (req: Request) => {
  const { ids, method } = await parseBody(req, expensePaySchema);
  const rows = await prisma.expense.findMany({ where: { id: { in: ids }, isPaid: false } });
  const paidAt = new Date();
  await prisma.expense.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { isPaid: true, paidAt, method } });
  return ok({
    paid: rows.length,
    ids: rows.map((r) => r.id),
    total: round2(rows.reduce((s, r) => s + r.amount, 0)),
    qty: rows.reduce((s, r) => s + (r.quantity ?? 0), 0),
    paidAt,
  });
});
