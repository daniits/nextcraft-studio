import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { checkoutSchema } from "@/lib/schemas";
import { checkout } from "@/lib/server/pos";
import { kickQueue } from "@/lib/server/whatsapp";
import { plateKey, round2 } from "@/lib/utils";

/** POS checkout. */
export const POST = handle(async (req: Request) => {
  const input = await parseBody(req, checkoutSchema);
  const result = await checkout(input);
  if (result.whatsappQueued) kickQueue();
  return ok(result, { status: 201 });
});

/** History search: ?vehicle=&phone=&name=&from=yyyy-mm-dd&to=yyyy-mm-dd&unpaid=1 */
export const GET = handle(async (req: Request) => {
  const vehicle = searchParam(req, "vehicle");
  const phone = searchParam(req, "phone");
  const name = searchParam(req, "name");
  const from = searchParam(req, "from");
  const to = searchParam(req, "to");
  const unpaid = searchParam(req, "unpaid") === "1";
  const phoneFrag = phone?.replace(/\D/g, "").replace(/^(0092|92|0)/, "");

  const and: Prisma.InvoiceWhereInput[] = [];
  if (vehicle) and.push({ vehicle: { plateKey: { contains: plateKey(vehicle) } } });
  if (phoneFrag) and.push({ customerPhone: { contains: phoneFrag } });
  if (name) and.push({ customerName: { contains: name } });
  if (unpaid) and.push({ remaining: { gt: 0 } });
  if (from) and.push({ createdAt: { gte: new Date(`${from}T00:00:00`) } });
  if (to) and.push({ createdAt: { lte: new Date(`${to}T23:59:59.999`) } });

  const invoices = await prisma.invoice.findMany({
    where: { AND: and },
    include: { items: true },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const summary = {
    count: invoices.length,
    total: round2(invoices.reduce((s, i) => s + i.total, 0)),
    paid: round2(invoices.reduce((s, i) => s + i.paidAmount, 0)),
    remaining: round2(invoices.reduce((s, i) => s + i.remaining, 0)),
  };
  return ok({ invoices, summary });
});
