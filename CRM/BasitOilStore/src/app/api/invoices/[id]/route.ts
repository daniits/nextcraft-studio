import { ApiError, handle, idParam, ok, parseBody } from "@/lib/server/api";
import { getInvoice } from "@/lib/server/pos";
import { deleteInvoice, editInvoice } from "@/lib/server/invoice-edit";
import { invoiceEditSchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const invoice = await getInvoice(await idParam(params));
  if (!invoice) throw new ApiError(404, "Invoice not found");
  return ok(invoice);
});

/** Edit a saved bill (items, discount, paid, date, KM, worker, note) — stock & khata follow. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const id = await idParam(params);
  const input = await parseBody(req, invoiceEditSchema);
  return ok(await editInvoice(id, input));
});

/** Delete a bill — stock back, udhaar off the khata. */
export const DELETE = handle(async (_req: Request, { params }: Ctx) => ok(await deleteInvoice(await idParam(params))));
