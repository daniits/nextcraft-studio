/**
 * WhatsApp Cloud API (Meta) — sending messages and checking webhook signatures.
 *
 * Env (from Meta → your app → WhatsApp → API Setup):
 *   WHATSAPP_TOKEN            permanent access token (System User token)
 *   WHATSAPP_PHONE_NUMBER_ID  the "Phone number ID" of 0344 0691631
 *   WHATSAPP_APP_SECRET       App settings → Basic → App secret (verifies webhooks really come from Meta)
 *   WHATSAPP_VERIFY_TOKEN     any secret text you also type into Meta's webhook settings
 *   WHATSAPP_API_VERSION      optional, default v25.0
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const VERSION = process.env.WHATSAPP_API_VERSION || "v25.0";

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

/** Meta signs the payload with non-ASCII characters written as \uXXXX escapes (lowercase hex). */
const escapeUnicode = (s: string) => s.replace(/[\u0080-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/**
 * Checks Meta's X-Hub-Signature-256 header against the request body — both the raw bytes and the
 * unicode-escaped form Meta documents. On a mismatch it logs non-secret details for debugging.
 */
export function validSignature(rawBody: string | Buffer, header: string | null) {
  // Several secrets may be given, comma-separated — the current one first, then a previous one while
  // Meta finishes switching after an "App secret → Reset" (it can keep signing with the old one for a while).
  const secrets = (process.env.WHATSAPP_APP_SECRET ?? "")
    .split(",")
    .map((s) => s.trim().replace(/^["']+|["']+$/g, ""))
    .filter(Boolean);
  if (!secrets.length || !header) return false;
  const given = header.trim().toLowerCase().replace(/^sha256=/, "");
  const text = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : rawBody;
  const variants = [Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(text, "utf8"), Buffer.from(escapeUnicode(text), "utf8")];
  const matches = (d: string) => d.length === given.length && timingSafeEqual(Buffer.from(d), Buffer.from(given));

  for (const [i, secret] of secrets.entries()) {
    if (variants.some((v) => matches(createHmac("sha256", secret).update(v).digest("hex")))) {
      if (i > 0) console.warn(`[whatsapp] signed with secret #${i + 1} (an older one) — Meta hasn't switched to the new App secret yet`);
      return true;
    }
  }
  console.warn("[whatsapp] signature mismatch", {
    bytes: variants[0].length,
    nonAscii: /[^\x00-\x7f]/.test(text),
    received: given.slice(0, 10),
    computed: secrets.map((s) => createHmac("sha256", s).update(variants[0]).digest("hex").slice(0, 10)),
    secrets: secrets.length,
  });
  return false;
}

async function send(to: string, payload: Record<string, unknown>) {
  if (!whatsappConfigured()) throw new Error("WhatsApp Cloud API is not configured");
  const res = await fetch(`https://graph.facebook.com/${VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, ...payload }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(`WhatsApp send failed (${res.status}): ${err?.error?.message ?? "unknown error"}`);
  }
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function sendText(to: string, body: string) {
  return send(to, { type: "text", text: { body: cut(body, 4096), preview_url: true } });
}

/** Up to 3 quick-reply buttons (titles max 20 characters). */
export function sendButtons(to: string, body: string, buttons: { id: string; title: string }[]) {
  return send(to, {
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: cut(body, 1024) },
      action: { buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: cut(b.title, 20) } })) },
    },
  });
}

/** A list menu (up to 10 rows; titles max 24, descriptions max 72 characters). */
export function sendList(to: string, body: string, button: string, rows: { id: string; title: string; description?: string }[]) {
  return send(to, {
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: cut(body, 1024) },
      action: {
        button: cut(button, 20),
        sections: [
          {
            title: "Choose one",
            rows: rows.slice(0, 10).map((r) => ({ id: r.id, title: cut(r.title, 24), ...(r.description ? { description: cut(r.description, 72) } : {}) })),
          },
        ],
      },
    },
  });
}

/** Incoming message from the webhook, reduced to what the bot needs. */
export type IncomingMessage = {
  id: string;
  from: string;
  profileName: string | null;
  /** Typed text (or the title of the tapped button / list row) */
  text: string;
  /** id of the tapped button / list row, if any */
  replyId: string | null;
};

type WebhookBody = {
  entry?: {
    changes?: {
      value?: {
        contacts?: { wa_id?: string; profile?: { name?: string } }[];
        messages?: {
          id: string;
          from: string;
          type: string;
          text?: { body?: string };
          interactive?: { type: string; button_reply?: { id: string; title: string }; list_reply?: { id: string; title: string } };
          button?: { text?: string; payload?: string };
        }[];
      };
    }[];
  }[];
};

export function parseWebhook(body: WebhookBody): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      for (const m of value?.messages ?? []) {
        const contact = value?.contacts?.find((c) => c.wa_id === m.from) ?? value?.contacts?.[0];
        const reply = m.interactive?.button_reply ?? m.interactive?.list_reply;
        out.push({
          id: m.id,
          from: m.from,
          profileName: contact?.profile?.name?.trim() || null,
          text: (m.text?.body ?? reply?.title ?? m.button?.text ?? "").trim(),
          replyId: reply?.id ?? m.button?.payload ?? null,
        });
      }
    }
  }
  return out;
}

/* ---------------- Message templates (needed to message someone first) ---------------- */

/** Template parameters can't contain new lines, tabs or more than 4 spaces in a row. */
const templateParam = (s: string) => cut(s.replace(/\s*[\r\n\t]+\s*/g, " · ").replace(/ {4,}/g, "   ").trim() || "-", 900);

/**
 * Sends an approved template. `buttons` are quick-reply payloads in button order — the tap comes back
 * to the webhook as a message whose replyId is that payload.
 */
export function sendTemplate(to: string, name: string, params: string[], buttons: string[] = [], language = "en") {
  return send(to, {
    type: "template",
    template: {
      name,
      language: { code: language },
      components: [
        { type: "body", parameters: params.map((p) => ({ type: "text", text: templateParam(p) })) },
        ...buttons.map((payload, i) => ({ type: "button", sub_type: "quick_reply", index: String(i), parameters: [{ type: "payload", payload }] })),
      ],
    },
  });
}

/** The templates the booking flow uses (category UTILITY, English). Created by /api/whatsapp/templates. */
export const TEMPLATES = {
  clientConfirm: {
    name: "nk_booking_confirm_request",
    body: "Assalam o Alaikum {{1}}! Thank you for booking with NK Studio & Films. Please check and confirm your booking {{2}}: {{3}}. Total: {{4}}. Tap Yes, confirm to send it to the studio, or Cancel if anything is wrong.",
    example: ["Ahmed Raza", "NK-3F2A1B", "Royal Shaadi · Mehndi Fri 4 Dec 7:00 PM, Barat Sat 5 Dec, Walima Sun 6 Dec · Rajanpur", "PKR 75,000"],
    buttons: ["Yes, confirm", "Cancel"],
  },
  adminRequest: {
    name: "nk_booking_admin_request",
    body: "New booking request {{1}} from {{2}} (WhatsApp {{3}}): {{4}}. Total: {{5}}. Do you want to confirm this booking?",
    example: ["NK-3F2A1B", "Ahmed Raza", "+923001234567", "Royal Shaadi · Mehndi Fri 4 Dec 7:00 PM, Barat Sat 5 Dec · Rajanpur", "PKR 75,000"],
    buttons: ["Confirm booking", "Reject"],
  },
  clientConfirmed: {
    name: "nk_booking_confirmed",
    body: "Good news {{1}}! Your booking {{2}} with NK Studio & Films is confirmed: {{3}}. Total: {{4}}. Your private photo gallery: {{5}} (PIN {{6}}). We will share the advance payment details in this chat.",
    example: ["Ahmed Raza", "NK-3F2A1B", "Mehndi Fri 4 Dec 7:00 PM, Barat Sat 5 Dec · Rajanpur", "PKR 75,000", "https://www.nkstudiorjp.com/?pin=714768", "714768"],
    buttons: [] as string[],
  },
} as const;

async function graph(path: string, init?: RequestInit) {
  const res = await fetch(`https://graph.facebook.com/${VERSION}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json", ...init?.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.error_user_msg || body?.error?.message || `Graph error ${res.status}`);
  return body;
}

/** Lists the booking templates on the WhatsApp Business Account and creates any that are missing. */
export async function ensureTemplates(create: boolean) {
  const waba = process.env.WHATSAPP_WABA_ID;
  if (!waba) throw new Error("Set WHATSAPP_WABA_ID (the WhatsApp Business Account ID) first");
  const list = await graph(`${waba}/message_templates?fields=name,status,category,language,rejected_reason&limit=200`);
  const existing = new Map<string, { status: string; category: string; rejected_reason?: string }>(
    (list.data ?? []).map((t: { name: string; status: string; category: string; rejected_reason?: string }) => [t.name, t]),
  );
  const out: Record<string, string> = {};
  for (const t of Object.values(TEMPLATES)) {
    const found = existing.get(t.name);
    if (found) {
      out[t.name] = `${found.status}${found.rejected_reason && found.rejected_reason !== "NONE" ? ` (${found.rejected_reason})` : ""} · ${found.category}`;
      continue;
    }
    if (!create) {
      out[t.name] = "missing";
      continue;
    }
    try {
      const made = await graph(`${waba}/message_templates`, {
        method: "POST",
        body: JSON.stringify({
          name: t.name,
          language: "en",
          category: "UTILITY",
          components: [
            { type: "BODY", text: t.body, example: { body_text: [t.example] } },
            ...(t.buttons.length ? [{ type: "BUTTONS", buttons: t.buttons.map((text) => ({ type: "QUICK_REPLY", text })) }] : []),
          ],
        }),
      });
      out[t.name] = `created — ${made.status ?? "PENDING"} (Meta is reviewing it)`;
    } catch (err) {
      out[t.name] = `error — ${(err as Error).message}`;
    }
  }
  return out;
}
