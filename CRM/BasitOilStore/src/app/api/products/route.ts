import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { productSchema } from "@/lib/schemas";
import { deriveProductFields, ensureBarcode } from "@/lib/server/inventory";
import { isLowStock } from "@/lib/stock";

export const GET = handle(async (req: Request) => {
  const q = searchParam(req, "q");
  const type = searchParam(req, "type");
  const low = searchParam(req, "low") === "1";
  const includeInactive = searchParam(req, "all") === "1";
  const limit = Math.min(Number(searchParam(req, "limit") ?? 500), 2000);

  const where: Prisma.ProductWhereInput = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(type ? { type } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q } },
            { brand: { contains: q } },
            { barcode: { equals: q } },
            { barcode: { contains: q } },
            { subType: { contains: q } },
          ],
        }
      : {}),
  };
  let products = await prisma.product.findMany({ where, orderBy: [{ type: "asc" }, { name: "asc" }], take: limit });
  if (low) products = products.filter(isLowStock);
  return ok(products);
});

export const POST = handle(async (req: Request) => {
  const data = await parseBody(req, productSchema);
  const product = await prisma.$transaction(async (tx) => {
    const p = await tx.product.create({ data: { ...data, ...deriveProductFields(data) } });
    await ensureBarcode(tx, p);
    return tx.product.findUniqueOrThrow({ where: { id: p.id } });
  });
  return ok(product, { status: 201 });
});
