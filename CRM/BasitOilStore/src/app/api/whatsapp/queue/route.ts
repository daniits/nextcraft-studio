import { z } from "zod";
import { prisma } from "@/lib/server/db";
import { ApiError, handle, ok, parseBody, searchParam } from "@/lib/server/api";
import { kickQueue } from "@/lib/server/whatsapp";
import { runReminders } from "@/lib/server/reminders";
import { phoneList, splitPhones } from "@/lib/utils";

export const GET = handle(async (req: Request) => {
  const status = searchParam(req, "status");
  const messages = await prisma.messageQueue.findMany({
    where: status ? { status } : {},
    orderBy: { id: "desc" },
    take: 200,
    include: { invoice: { select: { invoiceNo: true } } },
  });
  return ok(messages);
});

/**
 * { action: "retry", id } | { action: "retryFailed" } | { action: "delete", id }
 * | { action: "runReminders" } | { action: "send", phone, body }  (phone: one number or "first - second")
 */
export const POST = handle(async (req: Request) => {
  const body = await parseBody(
    req,
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("retry"), id: z.number().int() }),
      z.object({ action: z.literal("delete"), id: z.number().int() }),
      z.object({ action: z.literal("retryFailed") }),
      z.object({ action: z.literal("runReminders") }),
      z.object({ action: z.literal("send"), phone: z.string().min(5), body: z.string().min(1).max(4000) }),
    ]),
  );
  switch (body.action) {
    case "retry":
      await prisma.messageQueue.update({ where: { id: body.id }, data: { status: "PENDING", attempts: 0, scheduledAt: new Date() } });
      break;
    case "retryFailed":
      await prisma.messageQueue.updateMany({ where: { status: "FAILED" }, data: { status: "PENDING", attempts: 0, scheduledAt: new Date() } });
      break;
    case "delete":
      await prisma.messageQueue.delete({ where: { id: body.id } });
      return ok({ ok: true });
    case "runReminders":
      return ok(await runReminders({ force: true }));
    case "send": {
      const phones = phoneList(...splitPhones(body.phone));
      if (!phones.length) throw new ApiError(400, "Mobile number sahi likhein");
      await prisma.messageQueue.createMany({ data: phones.map((phone) => ({ phone, type: "CUSTOM", body: body.body })) });
      break;
    }
  }
  kickQueue();
  return ok({ ok: true });
});
