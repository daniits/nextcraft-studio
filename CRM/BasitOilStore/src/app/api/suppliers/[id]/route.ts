import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { supplierSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ id: string }> };

/** Supplier with full khata (transactions, newest first, with the items of each purchase/return). */
export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const supplier = await prisma.supplier.findUnique({
    where: { id },
    include: {
      transactions: {
        orderBy: [{ date: "desc" }, { id: "desc" }],
        include: {
          stockMovements: { include: { product: { select: { name: true, brand: true, type: true, packSizeLiters: true } } } },
        },
      },
    },
  });
  if (!supplier) throw new ApiError(404, "Supplier not found");
  return ok(supplier);
});

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const data = await parseBody(req, supplierSchema);
  return ok(await prisma.supplier.update({ where: { id }, data }));
});

/** Delete a supplier with its khata. Stock already received stays (Stock Log keeps the entries without supplier). */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  if (!(await prisma.supplier.findUnique({ where: { id } }))) throw new ApiError(404, "Supplier not found");
  await prisma.supplier.delete({ where: { id } });
  return ok({ deleted: true });
});
