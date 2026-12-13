import { prisma } from "@/lib/server/db";
import { ApiError, handle, ok, searchParam } from "@/lib/server/api";

/** Barcode scan lookup: returns { product } or { product: null } if unknown. */
export const GET = handle(async (req: Request) => {
  const barcode = searchParam(req, "barcode");
  if (!barcode) throw new ApiError(400, "barcode is required");
  const product = await prisma.product.findUnique({ where: { barcode } });
  return ok({ product });
});
