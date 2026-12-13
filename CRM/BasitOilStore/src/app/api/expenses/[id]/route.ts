import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { expenseSchema } from "@/lib/schemas";
import { expenseData } from "@/lib/utils";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const d = await parseBody(req, expenseSchema);
  const existing = await prisma.expense.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Expense not found");
  const data = expenseData(d);
  // keep the original payment time when it stays paid
  if (data.isPaid && existing.isPaid) data.paidAt = existing.paidAt;
  return ok(await prisma.expense.update({ where: { id }, data }));
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  await prisma.expense.delete({ where: { id } });
  return ok({ ok: true });
});
