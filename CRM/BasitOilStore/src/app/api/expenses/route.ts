import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { expenseSchema } from "@/lib/schemas";
import { expenseData, round2 } from "@/lib/utils";

/** ?from=yyyy-mm-dd&to=yyyy-mm-dd&category=&q= → { expenses, total, byCategory } */
export const GET = handle(async (req: Request) => {
  const from = searchParam(req, "from");
  const to = searchParam(req, "to");
  const category = searchParam(req, "category");
  const q = searchParam(req, "q");

  const where: Prisma.ExpenseWhereInput = {
    ...(category ? { category } : {}),
    ...(from || to
      ? {
          date: {
            ...(from ? { gte: new Date(`${from}T00:00:00`) } : {}),
            ...(to ? { lte: new Date(`${to}T23:59:59.999`) } : {}),
          },
        }
      : {}),
    ...(q ? { OR: [{ note: { contains: q } }, { paidTo: { contains: q } }, { category: { contains: q } }] } : {}),
  };
  const expenses = await prisma.expense.findMany({ where, orderBy: [{ date: "desc" }, { id: "desc" }], take: 2000 });

  const map = new Map<string, { total: number; count: number; qty: number }>();
  for (const e of expenses) {
    const c = map.get(e.category) ?? { total: 0, count: 0, qty: 0 };
    c.total += e.amount;
    c.count++;
    c.qty += e.quantity ?? 0;
    map.set(e.category, c);
  }
  const byCategory = [...map.entries()]
    .map(([category, v]) => ({ category, total: round2(v.total), count: v.count, qty: v.qty }))
    .sort((a, b) => b.total - a.total);
  // categories used before (for the custom-category suggestions)
  const used = await prisma.expense.groupBy({ by: ["category"], _count: true, orderBy: { _count: { category: "desc" } } });

  // Hisaab: everything still unpaid (any date), grouped per category + who to pay
  const unpaidRows = await prisma.expense.findMany({ where: { isPaid: false }, orderBy: [{ date: "asc" }, { id: "asc" }] });
  const groups = new Map<string, { category: string; paidTo: string | null; ids: number[]; qty: number; total: number; from: Date; to: Date }>();
  for (const e of unpaidRows) {
    const key = `${e.category}|${e.paidTo ?? ""}`;
    const g = groups.get(key) ?? { category: e.category, paidTo: e.paidTo, ids: [], qty: 0, total: 0, from: e.date, to: e.date };
    g.ids.push(e.id);
    g.qty += e.quantity ?? 0;
    g.total += e.amount;
    if (e.date < g.from) g.from = e.date;
    if (e.date > g.to) g.to = e.date;
    groups.set(key, g);
  }
  const unpaid = [...groups.values()].map((g) => ({ ...g, total: round2(g.total) })).sort((a, b) => b.total - a.total);

  return ok({
    expenses,
    total: round2(expenses.reduce((s, e) => s + e.amount, 0)),
    byCategory,
    usedCategories: used.map((u) => u.category),
    unpaid,
    unpaidTotal: round2(unpaid.reduce((s, g) => s + g.total, 0)),
  });
});

export const POST = handle(async (req: Request) => {
  const d = await parseBody(req, expenseSchema);
  const expense = await prisma.expense.create({ data: expenseData(d) });
  return ok(expense, { status: 201 });
});
