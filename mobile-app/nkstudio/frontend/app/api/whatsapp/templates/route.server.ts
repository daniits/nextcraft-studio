/**
 * GET /api/whatsapp/templates?check=<WHATSAPP_VERIFY_TOKEN>[&create=1]
 * Shows the approval status of the booking-flow message templates, and with create=1 submits any
 * missing ones to Meta for review. Needs WHATSAPP_WABA_ID and a token with whatsapp_business_management.
 */
import { connection } from "next/server";
import { ensureTemplates } from "@/lib/server/whatsapp";

const clean = (v: string | null | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();

export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  const expected = clean(process.env.WHATSAPP_VERIFY_TOKEN);
  if (!expected || clean(q.get("check")) !== expected) return new Response("Forbidden", { status: 403 });
  try {
    return Response.json(await ensureTemplates(q.get("create") === "1"), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
}
