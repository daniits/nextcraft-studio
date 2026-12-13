/**
 * POST /api/live/token — protected. Body: { eventId }
 *
 * Creates a Live Upload link for one event (valid LIVE_TOKEN_HOURS). The studio opens it on
 * the phone that receives the camera's photos (Canon Camera Connect); the NK Studio app then
 * uploads every new photo in the chosen folder to this event's gallery.
 *   openUrl → small web page with an "Open in app" button (put it in a QR for the phone to scan)
 *   appUrl  → Android intent link that opens the app's Live Upload screen directly
 */
import { z } from "zod";
import { ApiError, handle, json, parseBody, requireStudio, siteUrl } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { createLiveToken, liveAppUrl } from "@/lib/server/live-token";

const schema = z.object({ eventId: z.string().uuid() });

export const POST = handle(async (req: Request) => {
  const { studioId } = await requireStudio();
  const { eventId } = await parseBody(req, schema);
  const event = await db.event.findFirst({ where: { id: eventId, studioId }, select: { id: true, clientName: true, eventType: true } });
  if (!event) throw new ApiError(404, "Event not found");

  const { token, expiresAt } = createLiveToken(studioId, event.id);
  const eventName = `${event.clientName} · ${event.eventType}`;
  return json({
    token,
    expiresAt,
    eventName,
    openUrl: `${siteUrl()}/api/live/open?t=${encodeURIComponent(token)}`,
    appUrl: liveAppUrl({ token, eventId: event.id, eventName }),
  });
});
