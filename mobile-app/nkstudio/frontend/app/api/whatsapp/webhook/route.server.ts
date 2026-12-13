/**
 * WhatsApp Cloud API webhook — the booking bot's inbox.
 *   GET  → Meta's one-time verification (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN)
 *   POST → incoming messages; each is answered by lib/server/wa-bot.ts
 * Set the Callback URL in Meta to: https://<your-site>/api/whatsapp/webhook
 */
import { connection } from "next/server";
import { aiConfigured } from "@/lib/server/ai-assistant";
import { BOOKING_STUDIO_EMAIL, bookingStudio } from "@/lib/server/booking";
import { db } from "@/lib/server/db";
import { handleMessage } from "@/lib/server/wa-bot";
import { parseWebhook, validSignature, whatsappConfigured } from "@/lib/server/whatsapp";

export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  // Forgive spaces / quotes pasted around the value in Vercel
  const clean = (v: string | null | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
  const expected = clean(process.env.WHATSAPP_VERIFY_TOKEN);

  // Health check for the bot: /api/whatsapp/webhook?check=<WHATSAPP_VERIFY_TOKEN>
  if (q.has("check")) {
    if (!expected || clean(q.get("check")) !== expected) return new Response("Forbidden", { status: 403 });
    return Response.json(await healthCheck(), { headers: { "Cache-Control": "no-store" } });
  }
  const ok = q.get("hub.mode") === "subscribe" && expected.length > 0 && clean(q.get("hub.verify_token")) === expected;
  return ok ? new Response(q.get("hub.challenge") ?? "", { status: 200 }) : new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  await connection();
  // Check the signature on the exact bytes Meta sent
  const bytes = Buffer.from(await req.arrayBuffer());
  const raw = bytes.toString("utf8");
  if (!validSignature(bytes, req.headers.get("x-hub-signature-256"))) return new Response("Invalid signature", { status: 401 });
  if (!whatsappConfigured()) return new Response("OK", { status: 200 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }

  // Reply to each message; errors are logged (Meta would otherwise keep re-sending the webhook)
  for (const message of parseWebhook(body as Parameters<typeof parseWebhook>[0])) {
    try {
      await handleMessage(message);
    } catch (err) {
      console.error("[whatsapp] bot error", err);
    }
  }
  return new Response("OK", { status: 200 });
}

/** What the bot needs in order to reply — each check says "ok" or why it fails. No secrets are returned. */
async function healthCheck() {
  const out: Record<string, string> = {};
  out.whatsappEnv = whatsappConfigured() ? "ok" : "missing WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID";
  out.appSecret = process.env.WHATSAPP_APP_SECRET ? "ok" : "missing WHATSAPP_APP_SECRET";
  out.aiAnswers = aiConfigured() ? "ok (Claude)" : "off — add ANTHROPIC_API_KEY to answer questions with AI";
  try {
    await db.waSession.count();
    out.databaseTable = "ok";
  } catch (err) {
    out.databaseTable = `error — run "npm run db:deploy:pg" (${(err as Error).message.slice(0, 120)})`;
  }
  try {
    out.bookingStudio = (await bookingStudio()) ? "ok" : `no studio account with login email ${BOOKING_STUDIO_EMAIL}`;
  } catch (err) {
    out.bookingStudio = `error (${(err as Error).message.slice(0, 120)})`;
  }
  if (whatsappConfigured()) {
    const version = process.env.WHATSAPP_API_VERSION || "v25.0";
    const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}?fields=display_phone_number,verified_name`, {
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
    }).catch(() => null);
    const body = res ? await res.json().catch(() => ({})) : {};
    out.whatsappToken = res?.ok ? `ok — ${body.display_phone_number ?? "number"} (${body.verified_name ?? ""})` : `error — ${body?.error?.message ?? "no response"}`;
  }
  return out;
}
