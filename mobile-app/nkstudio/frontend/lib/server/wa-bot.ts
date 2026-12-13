/**
 * WhatsApp booking bot. Conversation:
 *   hi → package list → (per function) date & time → drones → name → venue → summary → ✅ Confirm
 * The confirmed booking lands in the studio dashboard as a REQUEST (lib/server/booking.ts).
 * "agent" / "Talk to us" pauses the bot for that chat for 24 h so a person can reply.
 */
import type { Prisma } from "@/generated/prisma/client";
import { fmtDate } from "@/lib/admin-data";
import { SITE } from "@/lib/config";
import { parseWhen } from "@/lib/parse-when";
import { DRONE_PER_FUNCTION, PACKAGES, crewLabel, packageById, packageLabel, pkr, quoteBooking, type PackageId } from "@/lib/packages";
import { fmtTime } from "@/lib/schedule";
import { bookingStudio, createBooking, isDayFull, todayPk } from "./booking";
import { db } from "./db";
import { aiAnswer, type ChatTurn } from "./ai-assistant";
import { adminDecision, isAdminNumber } from "./booking-notify";
import {
  answerAvailability,
  answerFaq,
  askCancel,
  bookingRefIn,
  bookingsSummary,
  clientConfirm,
  clientDecline,
  detectIntent,
  doCancel,
  keepBooking,
  showForClientConfirm,
  showStatus,
  startCancel,
} from "./wa-bot-extras";
import { sendButtons, sendList, sendText, type IncomingMessage } from "./whatsapp";

type Fn = { type: string; date: string; time: string | null; drones: number };
type Data = { pkgId?: PackageId; functions?: Fn[]; name?: string; venue?: string; chat?: ChatTurn[] };
type State = "idle" | "package" | "date" | "drone" | "name" | "venue" | "confirm";

const PAUSE_HOURS = 24;
const RESTART = /^(menu|restart|start over|main menu|new booking)\b/i;
/** Only when the message starts with it — so a venue like "Team Marquee" doesn't hand the chat over */
const HUMAN = /^(agent|human|person|call me|talk to|baat karni|baat karo)\b/i;
const YES = /^(yes|y|ok|okay|confirm|done|haan|han|ji|jee|g)\b/i;

const when = (f: { date: string; time: string | null }) => `${fmtDate(f.date, true)}${f.time ? `, ${fmtTime(f.time)}` : ""}`;

/* ---------------- Messages ---------------- */

async function welcome(to: string, name: string | null) {
  await sendList(
    to,
    `Assalam o Alaikum${name ? ` ${name.split(" ")[0]}` : ""}! 👋 Welcome to *${SITE.name}*.\n\nBook your Mehndi, Barat & Walima coverage right here in one minute. Choose a package 👇\n\n🚁 Drone: ${pkr(DRONE_PER_FUNCTION)} per drone, per function`,
    "View packages",
    [
      ...PACKAGES.map((p) => ({
        id: `pkg:${p.id}`,
        title: `${p.name}${p.featured ? " ⭐" : ""}`,
        description: `${pkr(p.price)} · ${p.tagline}`,
      })),
      { id: "pkg:custom", title: "Build Your Own", description: "Pick your own functions & crew on our website" },
      { id: "status", title: "📋 My booking", description: "Check status & balance, or cancel your booking" },
      { id: "human", title: "Talk to the team", description: "A person will reply to you here" },
    ],
  );
}

function askDate(to: string, type: string, prefix = "") {
  return sendText(to, `${prefix}📅 When is the *${type}*?\nSend the date & time, e.g. *4 Dec 7pm* (time is optional).`);
}

function askDrones(to: string, pkgId: PackageId) {
  const types = packageById(pkgId)?.functions.map((f) => f.type) ?? [];
  return sendButtons(
    to,
    `🚁 Would you like drone coverage? Each drone is ${pkr(DRONE_PER_FUNCTION)} per function.\n\nTap a button, or reply with the number of drones for ${types.join(", ")} — e.g. *0 1 1*.`,
    [
      { id: "drone:none", title: "No drone" },
      { id: "drone:each", title: "1 drone every day" },
      { id: "drone:bw", title: "Barat & Walima" },
    ],
  );
}

function summary(data: Required<Data>) {
  const pkg = packageById(data.pkgId);
  const quote = quoteBooking(
    data.pkgId,
    data.functions.map((f) => {
      const crew = pkg?.functions.find((pf) => pf.type === f.type)?.crew ?? { photographers: 1, videographers: 1 };
      return { ...crew, type: f.type, drones: f.drones };
    }),
  );
  return {
    quote,
    text: [
      `📝 *Your booking*`,
      `Package: ${packageLabel(data.pkgId)}${pkg ? ` — ${pkr(pkg.price)}` : ""}`,
      ``,
      ...data.functions.map((f) => {
        const crew = pkg?.functions.find((pf) => pf.type === f.type)?.crew;
        return `• *${f.type}* — ${when(f)}${crew ? `\n   ${crewLabel(crew)}` : ""}${f.drones ? ` · ${f.drones} drone${f.drones > 1 ? "s" : ""}` : ""}`;
      }),
      ``,
      `👤 Name: ${data.name}`,
      `📍 Venue: ${data.venue}`,
      ...(quote.drones ? [`🚁 Drone: ${quote.drones} × ${pkr(DRONE_PER_FUNCTION)} = ${pkr(quote.droneTotal)}`] : []),
      `💰 *Total: ${pkr(quote.total)}*`,
    ].join("\n"),
  };
}

/* ---------------- Session ---------------- */

async function save(phone: string, state: State, data: Data) {
  await db.waSession.update({ where: { phone }, data: { state, data: data as Prisma.InputJsonValue } });
}

async function restart(m: IncomingMessage) {
  await save(m.from, "package", {});
  await welcome(m.from, m.profileName);
}

async function handOver(m: IncomingMessage) {
  await db.waSession.update({ where: { phone: m.from }, data: { state: "idle", pausedUntil: new Date(Date.now() + PAUSE_HOURS * 3600_000) } });
  await sendText(m.from, `Thank you! 🙏 A team member will reply to you here soon.\n\n(Type *menu* anytime to book with our assistant.)`);
}

/* ---------------- Main handler ---------------- */

export async function handleMessage(m: IncomingMessage) {
  const existing = await db.waSession.findUnique({ where: { phone: m.from } });
  if (existing?.lastMessageId === m.id) return; // Meta re-delivered the same message
  const session = existing
    ? await db.waSession.update({ where: { phone: m.from }, data: { lastMessageId: m.id } })
    : await db.waSession.create({ data: { phone: m.from, lastMessageId: m.id } });

  const text = m.text;
  const id = m.replyId ?? "";

  // Admin's [Confirm booking] / [Reject] buttons on a new request
  if (id.startsWith("adminok:") || id.startsWith("adminno:")) {
    if (!isAdminNumber(m.from)) return sendText(m.from, `Only the studio can confirm bookings.`);
    return sendText(m.from, await adminDecision(id.startsWith("adminok:"), id.slice(8)));
  }

  // Website bookings: "Confirm my booking NK-XXXXXX" and its ✅ / ❌ buttons — handled even while a person has the chat
  const ref = !id ? bookingRefIn(text) : null;
  if (ref || id.startsWith("clientok:") || id.startsWith("clientno:")) {
    const studio = await bookingStudio();
    if (studio) {
      if (ref) return showForClientConfirm(m.from, studio.id, ref);
      if (id.startsWith("clientok:")) return clientConfirm(m.from, studio.id, id.slice(9));
      return clientDecline(m.from, studio.id, id.slice(9));
    }
  }

  // A person is handling this chat — stay quiet unless the client asks for the menu again
  if (session.pausedUntil && session.pausedUntil > new Date()) {
    if (!RESTART.test(text)) return;
    await db.waSession.update({ where: { phone: m.from }, data: { pausedUntil: null } });
    return restart(m);
  }

  if (id === "human" || (HUMAN.test(text) && !id)) return handOver(m);
  if (id === "restart" || RESTART.test(text)) return restart(m);

  const studio = await bookingStudio();
  if (!studio) {
    await sendText(m.from, `Assalam o Alaikum! Online booking is being set up — a team member will reply to you soon. 🙏`);
    return handOver(m);
  }

  const state = session.state as State;
  const data = (session.data ?? {}) as Data;
  const today = todayPk();

  // Buttons from "My booking" / cancel messages work at any step
  if (id === "status") return showStatus(m.from, studio.id);
  if (id === "cancel") return startCancel(m.from, studio.id);
  if (id.startsWith("cancel:")) return askCancel(m.from, studio.id, id.slice(7));
  if (id.startsWith("cancelyes:")) return doCancel(m.from, studio.id, id.slice(10));
  if (id === "cancelno") return keepBooking(m.from);

  // Voice notes, photos, stickers… have no text
  if (!text && !id) return sendText(m.from, `I can only read text messages 🙏 Please type your message — or type *agent* to talk to a person.`);

  const midBooking = state === "date" || state === "drone" || state === "name" || state === "venue" || state === "confirm";
  if (midBooking && !id) {
    // "cancel"/"stop" while booking = stop this new booking (not an existing one)
    if (/^(cancel|stop|band karo|rehne do|rehnay do)\b/i.test(text)) {
      await save(m.from, "idle", {});
      return sendText(m.from, `OK, I've stopped this booking — nothing was saved.\nType *menu* to start again, or *my booking* to manage an existing booking.`);
    }
    if (/^(status|my booking|meri booking)\b/i.test(text)) return showStatus(m.from, studio.id);
  }

  if (!midBooking && !id) {
    const intent = detectIntent(text);
    if (intent === "status") return showStatus(m.from, studio.id);
    if (intent === "cancel") return startCancel(m.from, studio.id);
    if (intent === "packages") return restart(m);
    if (await answerFaq(m.from, intent)) return;
    if (intent === "question") {
      // "Is 5 Dec free?" → availability
      if (await answerAvailability(m.from, studio.id, text)) return;

      // Any other question → AI answers from the studio facts (keeps a short chat memory for follow-ups)
      const history = (data.chat ?? []).slice(-6);
      const ai = await aiAnswer({ question: text, history, bookings: await bookingsSummary(studio.id, m.from) });
      if (ai.reply) {
        const chat = [...history, { role: "user" as const, text }, { role: "assistant" as const, text: ai.reply }].slice(-6);
        await save(m.from, state === "package" ? "package" : "idle", { ...data, chat });
        return sendText(m.from, ai.reply);
      }

      // The AI says a person should answer (or it's unavailable) → the team
      await db.waSession.update({
        where: { phone: m.from },
        data: { state: "idle", pausedUntil: new Date(Date.now() + PAUSE_HOURS * 3600_000) },
      });
      return sendText(
        m.from,
        `Thanks for your question! 🙏 I've passed it to our team and they'll reply here soon.\n\n(Type *menu* anytime to book, or *my booking* to check your booking.)`,
      );
    }
  }

  switch (state) {
    case "package": {
      const pick =
        id.startsWith("pkg:") ? (id.slice(4) as PackageId) : ({ "1": "classic", "2": "royal", "3": "shahi", "4": "custom" } as Record<string, PackageId>)[text] ??
        (["classic", "royal", "shahi", "custom"] as PackageId[]).find((p) => text.toLowerCase().includes(p));
      if (!pick) return welcome(m.from, m.profileName);
      if (pick === "custom") {
        await save(m.from, "idle", {});
        return sendText(
          m.from,
          `Build your own package here — choose any functions, photographers, videographers & drones and see the price instantly:\n👉 ${SITE.url}/#book\n\nYour booking reaches us immediately. Type *agent* if you'd rather talk to us.`,
        );
      }
      const pkg = packageById(pick)!;
      await save(m.from, "date", { pkgId: pick, functions: [] });
      return askDate(m.from, pkg.functions[0].type, `*${pkg.name}* — ${pkr(pkg.price)} ✅\n${pkg.tagline}\n\n`);
    }

    case "date": {
      const pkg = data.pkgId ? packageById(data.pkgId) : null;
      if (!pkg) return restart(m);
      const done = data.functions ?? [];
      const type = pkg.functions[done.length]?.type;
      if (!type) return restart(m);

      const parsed = parseWhen(text, today);
      if (!parsed) return sendText(m.from, `Sorry, I couldn't read that date 🙏\nPlease send it like *4 Dec 7pm* or *04/12/2026* for the *${type}*.`);
      if (parsed.date < today) return sendText(m.from, `That date has already passed. Please send an upcoming date for the *${type}*.`);
      if (await isDayFull(studio.id, parsed.date)) {
        return sendText(m.from, `😔 Sorry, *${fmtDate(parsed.date, true)}* is already fully booked.\nPlease send another date for the *${type}* — or type *agent* to talk to us.`);
      }

      const functions = [...done, { type, date: parsed.date, time: parsed.time, drones: 0 }];
      const next = pkg.functions[functions.length]?.type;
      if (next) {
        await save(m.from, "date", { ...data, functions });
        return askDate(m.from, next, `✅ ${type}: ${when(parsed)}\n\n`);
      }
      await save(m.from, "drone", { ...data, functions });
      await sendText(m.from, `✅ ${type}: ${when(parsed)}`);
      return askDrones(m.from, data.pkgId!);
    }

    case "drone": {
      const fns = data.functions ?? [];
      let drones: number[] | null = null;
      if (id === "drone:none" || /^(no|none|nahi|nahin|0)$/i.test(text)) drones = fns.map(() => 0);
      else if (id === "drone:each") drones = fns.map(() => 1);
      else if (id === "drone:bw") drones = fns.map((f) => (/barat|walima/i.test(f.type) ? 1 : 0));
      else {
        const nums = (text.match(/\d+/g) ?? []).map(Number);
        if (nums.length === 1) drones = fns.map(() => nums[0]);
        else if (nums.length === fns.length) drones = nums;
      }
      if (!drones || drones.some((n) => n > 3)) {
        return sendText(m.from, `Please tap a button, or send the number of drones (0–3) for each function — e.g. *0 1 1*.`);
      }
      const withDrones = fns.map((f, i) => ({ ...f, drones: drones![i] }));
      await save(m.from, "name", { ...data, functions: withDrones });
      if (m.profileName) {
        return sendButtons(m.from, `👤 What name should the booking be under?\nTap below or type the name.`, [
          { id: "name:profile", title: `Use ${m.profileName.split(" ")[0]}` },
        ]);
      }
      return sendText(m.from, `👤 What name should the booking be under?`);
    }

    case "name": {
      const name = id === "name:profile" && m.profileName ? m.profileName : text;
      if (name.length < 2 || name.length > 120) return sendText(m.from, `Please type the name for the booking (e.g. *Ahmed Raza*).`);
      await save(m.from, "venue", { ...data, name });
      return sendText(m.from, `📍 Where is the venue? (hall name and city)`);
    }

    case "venue": {
      if (text.length < 2 || text.length > 160) return sendText(m.from, `Please type the venue — e.g. *Royal Marquee, Rajanpur*.`);
      const next = { ...data, venue: text } as Required<Data>;
      await save(m.from, "confirm", next);
      return sendButtons(m.from, `${summary(next).text}\n\nShall I book these dates for you?`, [
        { id: "confirm", title: "✅ Confirm booking" },
        { id: "restart", title: "🔁 Start over" },
        { id: "human", title: "👤 Talk to us" },
      ]);
    }

    case "confirm": {
      if (id !== "confirm" && !YES.test(text)) {
        return sendButtons(m.from, `Tap *Confirm booking* to reserve your dates, or *Start over* to change something.`, [
          { id: "confirm", title: "✅ Confirm booking" },
          { id: "restart", title: "🔁 Start over" },
        ]);
      }
      const full = data as Required<Data>;
      const pkg = packageById(full.pkgId);
      // Someone else may have taken a date while we were chatting
      for (const f of full.functions) {
        if (await isDayFull(studio.id, f.date)) {
          await save(m.from, "idle", {});
          return sendText(m.from, `😔 Sorry, *${fmtDate(f.date, true)}* just got fully booked. Type *menu* to choose other dates, or *agent* to talk to us.`);
        }
      }
      const saved = await createBooking(studio.id, {
        pkgId: full.pkgId,
        name: full.name,
        phone: m.from,
        venue: full.venue,
        functions: full.functions.map((f) => ({
          ...f,
          photographers: pkg?.functions.find((pf) => pf.type === f.type)?.crew.photographers ?? 1,
          videographers: pkg?.functions.find((pf) => pf.type === f.type)?.crew.videographers ?? 1,
        })),
      });
      await save(m.from, "idle", {});
      return sendText(
        m.from,
        `✅ *Booking received!*\nReference: *${saved.reference}*\nTotal: *${pkr(saved.total)}*\n\nYour dates are reserved for you. We'll confirm here shortly with the advance payment details and your private gallery PIN.\n\nJazakAllah! 🤍 — ${studio.studioName}`,
      );
    }

    default:
      // idle / unknown: any message ("hi", "salam", a question…) starts with the package menu
      return restart(m);
  }
}
