import { prisma } from "@/lib/server/db";
import { handle, ok } from "@/lib/server/api";
import { isLowStock } from "@/lib/stock";
import { round2 } from "@/lib/utils";
import { whatsappStatus } from "@/lib/server/whatsapp";

export const GET = handle(async () => {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const in7days = new Date(startOfDay.getTime() + 8 * 86400000);

  const [today, month, products, receivable, payable, damage, queue, dueVehicles, recent] = await Promise.all([
    prisma.invoice.aggregate({ where: { createdAt: { gte: startOfDay } }, _sum: { total: true, paidAmount: true, costTotal: true }, _count: true }),
    prisma.invoice.aggregate({ where: { createdAt: { gte: startOfMonth } }, _sum: { total: true, costTotal: true }, _count: true }),
    prisma.product.findMany({ where: { isActive: true } }),
    prisma.customer.aggregate({ where: { balance: { gt: 0 } }, _sum: { balance: true }, _count: true }),
    prisma.supplier.aggregate({ where: { balance: { gt: 0 } }, _sum: { balance: true }, _count: true }),
    prisma.stockMovement.aggregate({ where: { type: "DAMAGE", createdAt: { gte: startOfMonth } }, _sum: { totalValue: true } }),
    prisma.messageQueue.groupBy({ by: ["status"], _count: true }),
    prisma.vehicle.findMany({
      where: { nextServiceDate: { lt: in7days } },
      include: { customer: { select: { name: true, phone: true, phone2: true } } },
      orderBy: { nextServiceDate: "asc" },
      take: 20,
    }),
    prisma.invoice.findMany({ orderBy: { createdAt: "desc" }, take: 8, select: { id: true, invoiceNo: true, customerName: true, vehicleNumber: true, total: true, remaining: true, createdAt: true } }),
  ]);

  const lowStock = products.filter(isLowStock);
  const [expToday, expMonth] = await Promise.all([
    prisma.expense.aggregate({ where: { date: { gte: startOfDay } }, _sum: { amount: true } }),
    prisma.expense.aggregate({ where: { date: { gte: startOfMonth } }, _sum: { amount: true } }),
  ]);
  // Udhaar to collect: due within 3 days or overdue (earliest first)
  const udhaarDue = await prisma.customer.findMany({
    where: { balance: { gt: 0 }, udhaarDueDate: { lt: new Date(startOfDay.getTime() + 4 * 86400000) } },
    select: { id: true, name: true, phone: true, phone2: true, balance: true, udhaarDueDate: true },
    orderBy: { udhaarDueDate: "asc" },
    take: 20,
  });
  return ok({
    today: {
      sales: round2(today._sum.total ?? 0),
      cash: round2(today._sum.paidAmount ?? 0),
      profit: round2((today._sum.total ?? 0) - (today._sum.costTotal ?? 0)),
      invoices: today._count,
    },
    month: {
      sales: round2(month._sum.total ?? 0),
      profit: round2((month._sum.total ?? 0) - (month._sum.costTotal ?? 0)),
      invoices: month._count,
      damageLoss: round2(damage._sum.totalValue ?? 0),
    },
    expenses: {
      today: round2(expToday._sum.amount ?? 0),
      month: round2(expMonth._sum.amount ?? 0),
      // month gross profit (sales − cost of goods) minus shop expenses
      netProfitMonth: round2((month._sum.total ?? 0) - (month._sum.costTotal ?? 0) - (expMonth._sum.amount ?? 0)),
    },
    receivable: { amount: round2(receivable._sum.balance ?? 0), customers: receivable._count },
    payable: { amount: round2(payable._sum.balance ?? 0), suppliers: payable._count },
    lowStock,
    udhaarDue,
    queue: Object.fromEntries(queue.map((q) => [q.status, q._count])),
    dueVehicles,
    recent,
    whatsapp: whatsappStatus().status,
  });
});
