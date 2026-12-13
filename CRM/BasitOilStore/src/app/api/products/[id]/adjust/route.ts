import { handle, idParam, ok, parseBody } from "@/lib/server/api";
import { stockAdjustSchema } from "@/lib/schemas";
import { adjustStock } from "@/lib/server/inventory";

export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = await idParam(params);
  const { actualStock, reason } = await parseBody(req, stockAdjustSchema);
  return ok(await adjustStock(id, actualStock, reason));
});
