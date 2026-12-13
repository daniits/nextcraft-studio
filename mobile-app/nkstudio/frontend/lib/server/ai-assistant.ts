/**
 * AI answers for the WhatsApp assistant (Claude via the Anthropic SDK).
 * Used for free-form questions the keyword rules don't cover. It answers only from the studio facts
 * below; when a question needs a person it returns `handoff` and the bot passes the chat to the team.
 *
 * Env: ANTHROPIC_API_KEY (console.anthropic.com → API keys). Without it the bot hands questions to the team.
 */
import Anthropic from "@anthropic-ai/sdk";
import { SITE } from "@/lib/config";
import { CUSTOM_RATES, DRONE_PER_FUNCTION, PACKAGES, crewLabel, pkr } from "@/lib/packages";

const MODEL = "claude-opus-5-5";
const HANDOFF = "HANDOFF";

export type ChatTurn = { role: "user" | "assistant"; text: string };

export function aiConfigured() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function getClient() {
  // WhatsApp expects a quick reply: keep each attempt short, retry once
  client ??= new Anthropic({ timeout: 20_000, maxRetries: 1 });
  return client;
}

/** Stable studio knowledge — kept byte-identical between requests so it can be cached. */
function systemPrompt() {
  const packages = PACKAGES.map(
    (p) =>
      `- *${p.name}* (${p.deal}) — ${pkr(p.price)}: ${p.functions.map((f) => `${f.type}: ${crewLabel(f.crew)}`).join("; ")}${p.featured ? " (most booked)" : ""}`,
  ).join("\n");

  return `You are the WhatsApp assistant of ${SITE.name}, a wedding photography and cinematography studio in ${SITE.city}, ${SITE.country}. You reply to clients who message the studio's WhatsApp.

How to reply:
- Answer in the same language and script the client used: English, Urdu, or Roman Urdu (Urdu written in English letters).
- Write like a friendly studio assistant on WhatsApp: short (1–5 lines), warm, no headings or lists unless they asked for several items. WhatsApp formatting only (*bold*). One emoji at most.
- Use only the studio facts below. Never invent prices, discounts, dates, availability, delivery times, policies or services that aren't listed, and don't make promises for the studio.
- Where it helps, tell them what they can type: *menu* to book a package, *my booking* to see their booking status and balance, *cancel* to cancel a booking, *agent* to talk to a person.
- If answering needs a person — anything the facts don't cover (discounts or negotiation, special requests, complaints, refunds, album or delivery timelines, questions about a specific date's details, anything you're unsure about) — reply with exactly ${HANDOFF} and nothing else.

Studio facts:
- Address: ${SITE.address}. Call: ${SITE.callNumbers.join(" / ")}. WhatsApp: +${SITE.whatsappNumber}.
- Website and online booking: ${SITE.url}/#book — portfolio: ${SITE.url}/#portfolio
- Areas: Rajanpur, D.G. Khan, Multan and destination events.
- Wedding packages (3-day coverage: Mehndi, Barat, Walima):
${packages}
- Drone: ${pkr(DRONE_PER_FUNCTION)} per drone, per function (e.g. 2 drones at the Barat = ${pkr(2 * DRONE_PER_FUNCTION)}). Can be added to any package.
- Build Your Own (custom package): choose any functions (e.g. Nikkah, Dholki, Engagement, Bridal Shoot) and crew — ${pkr(CUSTOM_RATES.photographer)} per photographer and ${pkr(CUSTOM_RATES.videographer)} per videographer, per function, plus drones. Built on the website.
- Advance and payment: ${SITE.advanceInfo}
- Every booking includes a private Live QR photo gallery: guests scan the QR at the event and see photos as they're uploaded, the couple hearts favourites for the album, and high-resolution downloads unlock once the booking is fully paid. The gallery link and 6-digit PIN are sent when the booking is confirmed.
- Bookings are made here on WhatsApp (type *menu*) or on the website; the studio confirms each booking.`;
}

/**
 * Answers a client's question. Returns the reply text, or `handoff: true` when a person should answer
 * (or the AI is unavailable / declined).
 */
export async function aiAnswer({
  question,
  history,
  bookings,
}: {
  question: string;
  /** Recent turns of this chat (oldest first) */
  history: ChatTurn[];
  /** The client's bookings on record, as plain text ("" if none) */
  bookings: string;
}): Promise<{ reply: string | null; handoff: boolean }> {
  if (!aiConfigured()) return { reply: null, handoff: true };

  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((t) => ({ role: t.role, content: t.text })),
    {
      role: "user",
      content: `${bookings ? `[This client's bookings on record]\n${bookings}\n\n` : ""}[Client's message]\n${question}`,
    },
  ];

  try {
    const response = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      // Short chat answers: low effort keeps replies fast; thinking stays adaptive (always on for this model)
      output_config: { effort: "low" },
      // If the model declines, the API retries on a suitable fallback model in the same call
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: systemPrompt(), cache_control: { type: "ephemeral" } }],
      messages,
    });

    if (response.stop_reason === "refusal") return { reply: null, handoff: true };
    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text || text.toUpperCase().startsWith(HANDOFF)) return { reply: null, handoff: true };
    return { reply: text.slice(0, 1500), handoff: false };
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error(`[ai] Claude API error ${err.status}:`, err.message);
    else console.error("[ai] failed", err);
    return { reply: null, handoff: true };
  }
}
