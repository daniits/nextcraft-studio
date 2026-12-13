import { prisma } from "@/lib/server/db";
import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { productSchema } from "@/lib/schemas";
import { deriveProductFields } from "@/lib/server/inventory";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      stockMovements: { orderBy: { createdAt: "desc" }, take: 100, include: { supplier: { select: { name: true } } } },
    },
  });
  if (!product) throw new ApiError(404, "Product not found");
  return ok(product);
});

/** Edit product master data. Stock is NOT edited here — use /adjust or stock in/out. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const data = await parseBody(req, productSchema);
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Product not found");
  if (existing.type !== data.type && (existing.totalLiters !== 0 || existing.stockQty !== 0))
    throw new ApiError(409, "Cannot change product type while it has stock. Adjust stock to 0 first.");
  const product = await prisma.product.update({
    where: { id },
    data: { ...data, barcode: data.barcode ?? existing.barcode, ...deriveProductFields(data) },
  });
  return ok(product);
});

/** Soft delete (keeps history intact). */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  await prisma.product.update({ where: { id }, data: { isActive: false } });
  return ok({ ok: true });
});
