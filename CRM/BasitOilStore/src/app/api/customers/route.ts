import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { ApiError, handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { customerCreateSchema } from "@/lib/schemas";
import { plateKey, splitPhones } from "@/lib/utils";

/** Customer list / search. ?q= (name, phone or vehicle no) &due=1 (only with udhaar) */
export const GET = handle(async (req: Request) => {
  const q = searchParam(req, "q");
  const due = searchParam(req, "due") === "1";
  /** khata=1: only customers whose khata is open (Customer Khata list) */
  const khata = searchParam(req, "khata") === "1";
  const phoneFrag = q?.replace(/\D/g, "").replace(/^(0092|92|0)/, "");
  const key = q ? plateKey(q) : "";

  const where: Prisma.CustomerWhereInput = {
    AND: [
      due ? { balance: { gt: 0 } } : {},
      khata ? { OR: [{ khata: true }, { balance: { not: 0 } }] } : {},
      q
        ? {
            OR: [
              { name: { contains: q } },
              ...(phoneFrag && phoneFrag.length >= 3 ? [{ phone: { contains: phoneFrag } }, { phone2: { contains: phoneFrag } }] : []),
              ...(key ? [{ vehicles: { some: { plateKey: { contains: key } } } }] : []),
            ],
          }
        : {},
    ],
  };
  const customers = await prisma.customer.findMany({
    where,
    include: { vehicles: { select: { id: true, number: true, model: true } }, _count: { select: { invoices: true } } },
    orderBy: due ? { balance: "desc" } : { updatedAt: "desc" },
    take: 300,
  });
  return ok(customers);
});

/** New customer (e.g. opening a khata without a POS bill). */
export const POST = handle(async (req: Request) => {
  const { name, phone, address, khata } = await parseBody(req, customerCreateSchema);
  const [p, p2] = splitPhones(phone);
  const existing = p ? await prisma.customer.findUnique({ where: { phone: p } }) : null;
  if (existing) {
    // same phone already a customer (e.g. from POS): just open their khata instead of failing
    if (khata) return ok(await prisma.customer.update({ where: { id: existing.id }, data: { khata: true } }));
    throw new ApiError(400, "Is phone number ka customer pehle se hai");
  }
  return ok(await prisma.customer.create({ data: { name, phone: p, phone2: p2, address, khata } }), { status: 201 });
});
