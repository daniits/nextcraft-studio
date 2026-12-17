import "server-only";
import { prisma } from "./db";
import { bool, getSettings, setSettings } from "./settings";
import { renderTemplate, shopTitle } from "./templates";
import { kickQueue } from "./whatsapp";
import { addMonths, formatDate, phoneList, toDateInput } from "@/lib/utils";

/**
 * Daily oil-change reminders. Finds vehicles whose nextServiceDate is due and that haven't
 * been reminded in this service cycle (lastReminderAt is reset to null on every new invoice),
 * and queues one WhatsApp message per vehicle to each number of the customer, staggered by waDelaySeconds (default 15 s).
 */
export async function runReminders({ force = false } = {}) {
  const settings = await getSettings();
  const today = toDateInput();
  if (!force && settings.lastReminderRun === today) return { skipped: true, queued: 0 };
  if (!bool(settings.waEnabled) || !bool(settings.waAutoReminder)) {
    await setSettings({ lastReminderRun: today });
    return { skipped: true, queued: 0, reason: "Reminders disabled" };
  }

  const endOfToday = new Date(`${today}T23:59:59.999`);
  const due = await prisma.vehicle.findMany({
    where: {
      nextServiceDate: { lte: endOfToday },
      lastReminderAt: null,
      customer: { phone: { not: null } },
    },
    include: { customer: true },
    orderBy: { nextServiceDate: "asc" },
  });

  const gap = Math.max(5, Number(settings.waDelaySeconds) || 15) * 1000;
  const now = Date.now();
  let i = 0;
  for (const v of due) {
    if (!v.customer?.phone) continue;
    const body = renderTemplate(settings.reminderTemplate, {
      name: v.customer.name,
      vehicle: v.number,
      model: v.model ?? "",
      lastDate: formatDate(v.lastServiceDate),
      lastKm: v.lastKm ?? "-",
      nextKm: v.nextKm ?? "-",
      nextDate: formatDate(v.nextServiceDate),
      shop: shopTitle(settings),
    });
    const phones = phoneList(v.customer.phone, v.customer.phone2);
    await prisma.$transaction([
      prisma.messageQueue.createMany({
        data: phones.map((phone, n) => ({ phone, type: "REMINDER", vehicleId: v.id, scheduledAt: new Date(now + (i + n) * gap), body })),
      }),
      prisma.vehicle.update({ where: { id: v.id }, data: { lastReminderAt: new Date() } }),
    ]);
    i += phones.length;
  }
  await setSettings({ lastReminderRun: today });
  if (i) kickQueue();
  console.log(`[reminders] queued ${i} reminder(s)`);
  return { skipped: false, queued: i };
}

/**
 * One time (the shop asked for 30-day reminders instead of 2.5 months):
 * old default 2.5 → 1 month, and gaadiyan whose next date was made with 2.5 months and not yet reminded
 * get next date = last service + 1 month. Dates set by hand are left alone.
 */
export async function switchRemindersTo30Days() {
  const s = await getSettings();
  if (s.reminder30Done) return;
  if (s.serviceIntervalMonths === "2.5") await setSettings({ serviceIntervalMonths: "1" });
  const months = Number(s.serviceIntervalMonths === "2.5" ? "1" : s.serviceIntervalMonths) || 1;
  const vehicles = await prisma.vehicle.findMany({
    where: { lastReminderAt: null, lastServiceDate: { not: null }, nextServiceDate: { not: null } },
  });
  let n = 0;
  for (const v of vehicles) {
    const old = addMonths(v.lastServiceDate!, 2.5).getTime();
    if (Math.abs(old - v.nextServiceDate!.getTime()) > 36 * 3600 * 1000) continue; // set by hand
    const next = addMonths(v.lastServiceDate!, months);
    await prisma.$transaction([
      prisma.vehicle.update({ where: { id: v.id }, data: { nextServiceDate: next } }),
      // the bill of that service shows the same date
      prisma.invoice.updateMany({ where: { vehicleId: v.id, createdAt: v.lastServiceDate! }, data: { nextServiceDate: next } }),
    ]);
    n++;
  }
  await setSettings({ reminder30Done: new Date().toISOString() });
  console.log(`[reminders] switched to ${months} month(s); ${n} gaadi date(s) updated`);
}

/** Gaadiyan whose reminder is still to go (soonest first), for the WhatsApp page. */
export async function upcomingReminders(take = 30) {
  return prisma.vehicle.findMany({
    where: { lastReminderAt: null, nextServiceDate: { not: null } },
    include: { customer: { select: { id: true, name: true, phone: true, phone2: true } } },
    orderBy: { nextServiceDate: "asc" },
    take,
  });
}
