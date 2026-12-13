import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { handle, ok, searchParam } from "@/lib/server/api";
import { round2 } from "@/lib/utils";

export const GET = handle(async (req: Request) => {
  const type = searchParam(req, "type");
  const productId = Number(searchParam(req, "productId")) || undefined;
  const from = searchParam(req, "from");
  const to = searchParam(req, "to");

  const where: Prisma.StockMovementWhereInput = {
    ...(type ? { type } : {}),
    ...(productId ? { productId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(`${from}T00:00:00`) } : {}),
            ...(to ? { lte: new Date(`${to}T23:59:59.999`) } : {}),
          },
        }
      : {}),
  };
  const movements = await prisma.stockMovement.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: {
      product: { select: { id: true, name: true, brand: true, type: true, packSizeLiters: true } },
      supplier: { select: { id: true, name: true } },
      invoice: { select: { id: true, invoiceNo: true } },
    },
  });
  const totalValue = round2(movements.reduce((s, m) => s + m.totalValue, 0));
  return ok({ movements, totalValue });
});
