import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { handle, ok, parseBody } from "@/lib/server/api";
import { ensureBarcode } from "@/lib/server/inventory";

/** Assign internal Code128 barcodes (BA000123) to products that have none. */
export const POST = handle(async (req: Request) => {
  const { productIds } = await parseBody(req, z.object({ productIds: z.array(z.number().int()).optional() }));
  const count = await prisma.$transaction(async (tx) => {
    const missing = await tx.product.findMany({
      where: { barcode: null, ...(productIds?.length ? { id: { in: productIds } } : {}) },
    });
    for (const p of missing) await ensureBarcode(tx, p);
    return missing.length;
  });
  return ok({ generated: count });
});
