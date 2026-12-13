import { handle, ok, parseBody } from "@/lib/server/api";
import { stockInSchema } from "@/lib/schemas";
import { stockIn } from "@/lib/server/inventory";

export const POST = handle(async (req: Request) => {
  const input = await parseBody(req, stockInSchema);
  return ok(await stockIn(input), { status: 201 });
});
