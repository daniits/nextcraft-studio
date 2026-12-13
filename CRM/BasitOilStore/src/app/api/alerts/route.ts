import { prisma } from "@/lib/server/db";
import { handle, ok } from "@/lib/server/api";
import { isLowStock } from "@/lib/stock";

/** Lightweight poll for the sidebar badge & low-stock notifications. */
export const GET = handle(async () => {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    select: { id: true, name: true, brand: true, type: true, packSizeLiters: true, totalLiters: true, stockQty: true, minPacks: true },
  });
  const low = products.filter(isLowStock);
  return ok({ lowStockCount: low.length, lowStock: low.slice(0, 50) });
});
