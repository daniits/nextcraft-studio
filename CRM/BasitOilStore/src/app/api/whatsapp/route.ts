import { z } from "zod";
import { handle, ok, parseBody } from "@/lib/server/api";
import { waPackage } from "@/lib/server/wa-package";
import { connectWhatsApp, logoutWhatsApp, whatsappStatus } from "@/lib/server/whatsapp";

/** Connection status + QR code (data URL) + message package counter for the WhatsApp page. */
export const GET = handle(async () => ok({ ...whatsappStatus(), package: await waPackage() }));

/** { action: "connect" | "logout" } */
export const POST = handle(async (req: Request) => {
  const { action } = await parseBody(req, z.object({ action: z.enum(["connect", "logout"]) }));
  if (action === "connect") await connectWhatsApp();
  else await logoutWhatsApp();
  return ok(whatsappStatus());
});
