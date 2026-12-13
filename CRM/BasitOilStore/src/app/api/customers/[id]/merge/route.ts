import { z } from "zod";
import { handle, idParam, ok, parseBody } from "@/lib/server/api";
import { mergeCustomers } from "@/lib/server/customers";

/** Move everything of this customer into another customer (same person, two records). */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const fromId = await idParam(params);
  const { intoId } = await parseBody(req, z.object({ intoId: z.number().int().positive() }));
  return ok(await mergeCustomers(fromId, intoId));
});
