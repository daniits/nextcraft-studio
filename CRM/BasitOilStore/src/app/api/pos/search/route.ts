import { prisma } from "@/lib/server/db";
import { handle, ok, searchParam } from "@/lib/server/api";
import { plateKey } from "@/lib/utils";

/**
 * POS smart search — by vehicle number (LEA-1234 / lea1234), phone (0300.. / 92300..) or customer name.
 * Returns vehicle-centric suggestions with their owner so the form can auto-fill.
 */
export const GET = handle(async (req: Request) => {
  const q = searchParam(req, "q") ?? "";
  if (q.length < 2) return ok({ vehicles: [], customers: [] });

  const key = plateKey(q);
  const digits = q.replace(/\D/g, "");
  // 0300-1234567 -> 3001234567 so it matches stored 923001234567
  const phoneFrag = digits.replace(/^(0092|92|0)/, "");

  const vehicles = await prisma.vehicle.findMany({
    where: {
      OR: [
        ...(key ? [{ plateKey: { contains: key } }] : []),
        { customer: { name: { contains: q } } },
        ...(phoneFrag.length >= 4 ? [{ customer: { phone: { contains: phoneFrag } } }, { customer: { phone2: { contains: phoneFrag } } }] : []),
      ],
    },
    // last visit's items → "last oil & liters" + "repeat last service" in POS
    include: { customer: true, invoices: { orderBy: { createdAt: "desc" }, take: 1, include: { items: true } } },
    orderBy: { lastServiceDate: "desc" },
    take: 10,
  });

  const customers = await prisma.customer.findMany({
    where: {
      OR: [{ name: { contains: q } }, ...(phoneFrag.length >= 4 ? [{ phone: { contains: phoneFrag } }, { phone2: { contains: phoneFrag } }] : [])],
    },
    include: {
      vehicles: {
        orderBy: { lastServiceDate: "desc" },
        include: { invoices: { orderBy: { createdAt: "desc" }, take: 1, include: { items: true } } },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 10,
  });

  return ok({ vehicles, customers });
});
