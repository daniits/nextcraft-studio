import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { supplierSchema } from "@/lib/schemas";

export const GET = handle(async (req: Request) => {
  const q = searchParam(req, "q");
  const suppliers = await prisma.supplier.findMany({
    where: q ? { OR: [{ name: { contains: q } }, { contactPerson: { contains: q } }, { phone: { contains: q } }] } : {},
    orderBy: { name: "asc" },
  });
  return ok(suppliers);
});

export const POST = handle(async (req: Request) => {
  const data = await parseBody(req, supplierSchema);
  return ok(await prisma.supplier.create({ data }), { status: 201 });
});
