import { ApiError, handle, idParam } from "@/lib/server/api";
import { getInvoice } from "@/lib/server/pos";
import { getSettings } from "@/lib/server/settings";
import { buildInvoicePdf } from "@/lib/pdf";
import { shopLogo } from "@/lib/server/logo";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const invoice = await getInvoice(await idParam(params));
  if (!invoice) throw new ApiError(404, "Invoice not found");
  const pdf = buildInvoicePdf(invoice, { ...(await getSettings()), logo: shopLogo() });
  return new Response(Buffer.from(pdf.output("arraybuffer")), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.invoiceNo}.pdf"`,
    },
  });
});
