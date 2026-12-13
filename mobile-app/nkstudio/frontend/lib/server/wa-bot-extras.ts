/**
 * WhatsApp assistant extras: "My booking" status, cancelling a booking, and quick answers to common
 * questions (location, advance, drone, our work, prices). Anything it can't answer is passed to the team.
 */
import { fmtDate, galleryLink } from "@/lib/admin-data";
import { SITE } from "@/lib/config";
import { parseWhen } from "@/lib/parse-when";
import { DRONE_PER_FUNCTION, pkr } from "@/lib/packages";
import { crewShort, fmtTime, normalizeSchedule } from "@/lib/schedule";
import { isDayFull, todayPk } from "./booking";
import { notifyAdminsNewRequest } from "./booking-notify";
import { db } from "./db";
import { sendButtons, sendList, sendText } from "./whatsapp";

/* ---------------- Understanding free text ---------------- */

export type Intent = "cancel" | "status" | "payment" | "location" | "drone" | "portfolio" | "packages" | "thanks" | "greeting" | "question" | null;

/** Rough meaning of a typed message (English + Roman Urdu). Order matters: the first match wins. */
export function detectIntent(raw: string): Intent {
  const t = ` ${raw.toLowerCase().replace(/\s+/g, " ").trim()} `;
  if (!raw.trim()) return null;
  if (/\b(cancel|cancell?ed|cancellation)\b|(nahi|nhi|nahin) karni|khatam kar/.test(t)) return "cancel";
  if (/(status|my booking|meri booking|booking (check|details?)|confirm (hu|ho|hui|hogai|hogayi)|confirmed\?|\bbalance\b|\bbaqi\b|\bbaki\b|remaining|reh ga|rehta|\bpin\b|gallery|kitna pay|paid)/.test(t)) return "status";
  if (/(advance|payment|\bpay\b|jazz ?cash|easy ?paisa|\bbank\b|account number|installment|\bqist\b|paise kaise)/.test(t)) return "payment";
  if (/(location|address|kahan|kahaan|kidhar|\bwhere\b|\bpata\b|\bmap\b|office)/.test(t)) return "location";
  if (/drone/.test(t)) return "drone";
  // Only when they want to SEE the work — "do you edit videos?" is a question for the team
  const see = /(dikha|dikhao|dikhayen|dikhaen|show|\bsee\b|dekh|link)/;
  const work = /(\bkaam\b|\bwork\b|videos?\b|photos?\b|pictures|samples?\b)/;
  if (/(portfolio|instagram|facebook|your work|(apka|aapka|ap ka|aap ka) kaam)/.test(t) || (see.test(t) && work.test(t))) return "portfolio";
  if (/(price|\brate|package|kitne ka|kitna|\bcost|charges|qeemat|\bdeal|budget)/.test(t)) return "packages";
  if (/^ (thanks|thank you|thx|shukriya|jazakallah|jazak allah|ok|okay|great|nice|👍)\b/.test(t)) return "thanks";
  if (/^ (hi+|hello|hey|salam|slam|assalam|asalam|aoa|a\.o\.a|start|book|booking)\b/.test(t)) return "greeting";
  if (/\?|^ (kya|kia|kyun|kyu|kab|kaise|kese|how|what|when|why|can|could|do you|is|are|will)\b/.test(t) || t.trim().split(" ").length >= 6) return "question";
  return null;
}

const MENU_HINT = `Type *menu* to book, or *my booking* to check your booking.`;

/** Quick answers. Returns true if it replied. */
export async function answerFaq(to: string, intent: Intent) {
  switch (intent) {
    case "location":
      await sendText(to, `📍 *${SITE.name}*\n${SITE.address}\n\n📞 Call: ${SITE.callNumbers.join(" / ")}\n\n${MENU_HINT}`);
      return true;
    case "payment":
      await sendText(to, `💳 ${SITE.advanceInfo}\n\n${MENU_HINT}`);
      return true;
    case "drone":
      await sendText(
        to,
        `🚁 Drone coverage is ${pkr(DRONE_PER_FUNCTION)} per drone, per function — e.g. 2 drones at the Barat = ${pkr(2 * DRONE_PER_FUNCTION)}. You can add drones while booking.\n\n${MENU_HINT}`,
      );
      return true;
    case "portfolio": {
      const social = [SITE.instagram, SITE.facebook].filter((u) => u && !/^https:\/\/(www\.)?(instagram|facebook)\.com\/?$/.test(u));
      await sendText(to, `📸 See our wedding work here:\n${SITE.url}/#portfolio${social.length ? `\n${social.join("\n")}` : ""}\n\n${MENU_HINT}`);
      return true;
    }
    case "thanks":
      await sendText(to, `You're welcome! 🤍\n${MENU_HINT}`);
      return true;
    default:
      return false;
  }
}

/** "Is 5 Dec free?" — if the message has a date, answer availability. Returns true if it replied. */
export async function answerAvailability(to: string, studioId: string, text: string) {
  const today = todayPk();
  const parsed = parseWhen(text, today);
  if (!parsed) return false;
  if (parsed.date < today) {
    await sendText(to, `That date has already passed. ${MENU_HINT}`);
    return true;
  }
  const full = await isDayFull(studioId, parsed.date);
  await sendText(
    to,
    full
      ? `😔 Sorry, *${fmtDate(parsed.date, true)}* is already fully booked. Please try another date — type *menu* to book.`
      : `✅ Good news — *${fmtDate(parsed.date, true)}* is available!\nType *menu* to book it now.`,
  );
  return true;
}

/* ---------------- My booking ---------------- */

const ref = (id: string) => `NK-${id.slice(0, 6).toUpperCase()}`;

const BOOKING_FIELDS = {
  id: true,
  eventType: true,
  eventDate: true,
  schedule: true,
  venue: true,
  totalAmount: true,
  paidAmount: true,
  paymentStatus: true,
  bookingStatus: true,
  packageName: true,
  pinCode: true,
} as const;

type BookingRow = Awaited<ReturnType<typeof db.event.findMany<{ select: typeof BOOKING_FIELDS }>>>[number];
const withSchedule = (e: BookingRow) => {
  const schedule = normalizeSchedule(e.schedule, e.eventType, e.eventDate.toISOString().slice(0, 10));
  return { ...e, schedule, lastDate: schedule[schedule.length - 1].date };
};

async function bookingsFor(studioId: string, phone: string) {
  const rows = await db.event.findMany({ where: { studioId, clientPhone: phone }, orderBy: { eventDate: "asc" }, select: BOOKING_FIELDS });
  const today = todayPk();
  return rows.map(withSchedule).filter((e) => e.lastDate >= today);
}
type Booking = ReturnType<typeof withSchedule>;

function bookingText(b: Booking) {
  const status =
    b.bookingStatus === "CANCELLED"
      ? "❌ Cancelled"
      : b.bookingStatus === "AWAITING_CLIENT"
        ? "📝 Waiting for your confirmation"
        : b.bookingStatus === "REQUEST"
          ? "⏳ Waiting for our confirmation"
          : "✅ Confirmed";
  const lines = [
    `📋 *Booking ${ref(b.id)}* — ${status}`,
    ...(b.packageName ? [`Package: ${b.packageName}`] : []),
    ...b.schedule.map((f) => {
      const crew = crewShort(f);
      return `• ${f.type} — ${fmtDate(f.date, true)}${f.time ? `, ${fmtTime(f.time)}` : ""}${crew ? ` (${crew})` : ""}`;
    }),
    `📍 ${b.venue}`,
  ];
  if (b.bookingStatus !== "CANCELLED" && b.totalAmount !== null) {
    const balance = b.paymentStatus === "PAID" ? 0 : Math.max(0, b.totalAmount - b.paidAmount);
    lines.push(
      ``,
      `💰 Total: ${pkr(b.totalAmount)}`,
      `✔️ Paid: ${pkr(b.paidAmount)}`,
      balance ? `🔸 *Balance: ${pkr(balance)}*` : `✅ Fully paid — JazakAllah!`,
    );
  }
  if (b.bookingStatus === "CONFIRMED") {
    lines.push(``, `📲 Your photo gallery: ${galleryLink(b.pinCode)}`, `🔐 Event PIN: ${b.pinCode}`);
  }
  return lines.join("\n");
}

/** The client's current bookings as plain text, for the AI assistant ("" if none). */
export async function bookingsSummary(studioId: string, phone: string) {
  const list = await bookingsFor(studioId, phone);
  return list.slice(0, 3).map(bookingText).join("\n\n");
}

export async function showStatus(to: string, studioId: string) {
  const list = await bookingsFor(studioId, to);
  if (!list.length) {
    return sendText(
      to,
      `I couldn't find an upcoming booking for this WhatsApp number.\n\nIf you booked with a different number, type *agent* and our team will help. Type *menu* to make a new booking.`,
    );
  }
  const active = list.filter((b) => b.bookingStatus !== "CANCELLED");
  const text = list.slice(0, 3).map(bookingText).join("\n\n");
  return sendButtons(
    to,
    text,
    active.length === 1
      ? [
          { id: `cancel:${active[0].id}`, title: "Cancel booking" },
          { id: "human", title: "Talk to us" },
          { id: "restart", title: "New booking" },
        ]
      : [
          ...(active.length ? [{ id: "cancel", title: "Cancel a booking" }] : []),
          { id: "human", title: "Talk to us" },
          { id: "restart", title: "New booking" },
        ],
  );
}

/* ---------------- Cancel ---------------- */

export async function startCancel(to: string, studioId: string) {
  const active = (await bookingsFor(studioId, to)).filter((b) => b.bookingStatus !== "CANCELLED");
  if (!active.length) {
    return sendText(to, `I couldn't find an active booking to cancel for this WhatsApp number. Type *agent* if you need help.`);
  }
  if (active.length === 1) return askCancel(to, studioId, active[0].id);
  return sendList(
    to,
    `Which booking would you like to cancel?`,
    "Choose booking",
    active.slice(0, 10).map((b) => ({
      id: `cancel:${b.id}`,
      title: ref(b.id),
      description: `${b.eventType} · ${fmtDate(b.schedule[0].date)}`,
    })),
  );
}

export async function askCancel(to: string, studioId: string, eventId: string) {
  const b = (await bookingsFor(studioId, to)).find((x) => x.id === eventId && x.bookingStatus !== "CANCELLED");
  if (!b) return sendText(to, `That booking can't be cancelled here (it may already be cancelled). Type *my booking* to check.`);
  return sendButtons(to, `${bookingText(b)}\n\n❓ Are you sure you want to *cancel* this booking? Your dates will be released.`, [
    { id: `cancelyes:${b.id}`, title: "Yes, cancel it" },
    { id: "cancelno", title: "No, keep it" },
  ]);
}

export async function doCancel(to: string, studioId: string, eventId: string) {
  const b = (await bookingsFor(studioId, to)).find((x) => x.id === eventId);
  if (!b || b.bookingStatus === "CANCELLED") return sendText(to, `This booking is already cancelled. ${MENU_HINT}`);
  // Only this client's own booking (matched by their WhatsApp number) can be cancelled
  const { count } = await db.event.updateMany({ where: { id: b.id, studioId, clientPhone: to }, data: { bookingStatus: "CANCELLED" } });
  if (!count) return sendText(to, `Sorry, I couldn't cancel that booking. Type *agent* and our team will help.`);
  const paid = b.paidAmount > 0;
  return sendText(
    to,
    `❌ Booking *${ref(b.id)}* has been cancelled and your dates are released.\n\n${
      paid ? `You had paid ${pkr(b.paidAmount)} — our team will contact you about your advance.\n\n` : ""
    }We hope to capture your special day another time 🤍\nType *menu* to make a new booking.`,
  );
}

export function keepBooking(to: string) {
  return sendText(to, `👍 Great — your booking stays as it is. ${MENU_HINT}`);
}

/* ---------------- Website bookings: the client confirms on WhatsApp ---------------- */

/** "Confirm my booking NK-3F2A1B" → "3f2a1b" */
export function bookingRefIn(text: string) {
  return text.match(/\bNK-?([0-9a-f]{6})\b/i)?.[1]?.toLowerCase() ?? null;
}

async function findByRef(studioId: string, ref: string) {
  const rows = await db.event.findMany({
    where: { studioId, createdAt: { gte: new Date(Date.now() - 90 * 86_400_000) } },
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: BOOKING_FIELDS,
  });
  const row = rows.find((e) => e.id.toLowerCase().startsWith(ref));
  return row ? withSchedule(row) : null;
}

/** Shows a website booking's details with Confirm / Cancel buttons. */
export async function showForClientConfirm(to: string, studioId: string, ref: string) {
  const b = await findByRef(studioId, ref);
  if (!b) {
    return sendText(to, `I couldn't find booking *NK-${ref.toUpperCase()}*. Please check the reference, or type *agent* and our team will help.`);
  }
  if (b.bookingStatus === "AWAITING_CLIENT") {
    return sendButtons(to, `${bookingText(b)}\n\nPlease check your booking details. Is everything correct?`, [
      { id: `clientok:${b.id}`, title: "✅ Confirm booking" },
      { id: `clientno:${b.id}`, title: "❌ Cancel" },
      { id: "human", title: "Talk to us" },
    ]);
  }
  if (b.bookingStatus === "REQUEST") {
    return sendText(to, `${bookingText(b)}\n\nYou've already confirmed this booking 👍 It's with ${SITE.name} for final confirmation — we'll message you here shortly.`);
  }
  if (b.bookingStatus === "CANCELLED") return sendText(to, `Booking *${ref.toUpperCase()}* was cancelled. ${MENU_HINT}`);
  return sendText(to, bookingText(b));
}

/** Client tapped ✅ — the booking goes to the studio (REQUEST); their WhatsApp number is saved on it. */
export async function clientConfirm(to: string, studioId: string, eventId: string) {
  const { count } = await db.event.updateMany({
    where: { id: eventId, studioId, bookingStatus: "AWAITING_CLIENT" },
    data: { bookingStatus: "REQUEST", clientPhone: to },
  });
  if (!count) return sendText(to, `This booking was already confirmed or cancelled. Type *my booking* to check it.`);
  await notifyAdminsNewRequest(eventId); // admin gets it with [Confirm booking] [Reject]
  return sendText(
    to,
    `✅ Thank you! Booking *${ref(eventId)}* is confirmed from your side and sent to ${SITE.name}.\n\nWe'll confirm your dates here shortly, with the advance details and your private gallery PIN. 🤍`,
  );
}

/** Client tapped ❌ on a website booking they hadn't confirmed yet. */
export async function clientDecline(to: string, studioId: string, eventId: string) {
  const { count } = await db.event.updateMany({
    where: { id: eventId, studioId, bookingStatus: "AWAITING_CLIENT" },
    data: { bookingStatus: "CANCELLED" },
  });
  if (!count) return sendText(to, `This booking was already confirmed or cancelled. Type *my booking* to check it.`);
  return sendText(to, `No problem — booking *${ref(eventId)}* has been cancelled and nothing is reserved. ${MENU_HINT}`);
}
