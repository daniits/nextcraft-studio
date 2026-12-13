import { z } from "zod";
import { handle, ok, parseBody } from "@/lib/server/api";
import { connectWhatsApp, logoutWhatsApp, whatsappStatus } from "@/lib/server/whatsapp";

/** Connection status + QR code (data URL) for the Settings page. */
export const GET = handle(async () => ok(whatsappStatus()));

/** { action: "connect" | "logout" } */
export const POST = handle(async (req: Request) => {
  const { action } = await parseBody(req, z.object({ action: z.enum(["connect", "logout"]) }));
  if (action === "connect") await connectWhatsApp();
  else await logoutWhatsApp();
  return ok(whatsappStatus());
});
