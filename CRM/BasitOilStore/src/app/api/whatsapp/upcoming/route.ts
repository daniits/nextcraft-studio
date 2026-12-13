import { handle, ok } from "@/lib/server/api";
import { upcomingReminders } from "@/lib/server/reminders";

/** Next oil-change reminders still to be sent. */
export const GET = handle(async () => ok(await upcomingReminders()));
