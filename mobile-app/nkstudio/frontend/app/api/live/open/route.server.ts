/**
 * GET /api/live/open?t=<token> — PUBLIC landing page for a Live Upload link.
 * Scanned from the dashboard's QR on the studio's phone; its button opens the NK Studio app's
 * Live Upload screen (Android intent link). The token itself is what authorises uploads.
 */
import { connection } from "next/server";
import { db } from "@/lib/server/db";
import { liveAppUrl, readLiveToken } from "@/lib/server/live-token";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#eee;font:16px/1.5 system-ui,sans-serif;padding:24px;box-sizing:border-box}
  main{max-width:420px;text-align:center}
  h1{font-size:1.3rem;color:#e8c766;margin:0 0 8px}
  p{color:#aaa;margin:0 0 20px}
  a.btn{display:inline-block;padding:14px 26px;border-radius:999px;background:linear-gradient(135deg,#f3d06b,#b8862f);color:#111;font-weight:600;text-decoration:none}
  ol{text-align:left;color:#aaa;font-size:.9rem;padding-left:20px;margin-top:24px}
</style></head><body><main>${body}</main></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}

export async function GET(req: Request) {
  await connection();
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const live = readLiveToken(token);
  const event = live ? await db.event.findUnique({ where: { id: live.eventId }, select: { id: true, studioId: true, clientName: true, eventType: true } }) : null;
  if (!live || !event || event.studioId !== live.studioId) {
    return page("Link expired", `<h1>This Live Upload link has expired</h1><p>Create a new one from the studio dashboard → Live QR &amp; Raw Uploader → Live Upload from camera.</p>`);
  }
  const eventName = `${event.clientName} · ${event.eventType}`;
  const appUrl = liveAppUrl({ token, eventId: event.id, eventName });

  // Came back from the "Open app" link because the app isn't installed (or is an older version)
  if (new URL(req.url).searchParams.get("app") === "missing") {
    return page(
      "Install the NK Studio app",
      `<h1>The NK Studio app isn't installed on this phone</h1>
<p>Live Upload needs the latest NK Studio Android app — the version with the <b>Live Upload</b> screen. It isn't on the Play Store yet, so it's installed from an APK file.</p>
<ol><li>Install the latest <b>NK Studio APK</b> on this phone (ask your developer for the file, or build it with <code>npm run apk</code>).</li>
<li>Allow "Install unknown apps" for your browser or Files app when Android asks.</li>
<li>Come back to this page and tap the button again.</li></ol>
<a class="btn" href="${esc(appUrl)}">I've installed it — open the app</a>`,
    );
  }
  return page(
    "Live Upload",
    `<h1>Live Upload · ${esc(eventName)}</h1>
<p>Open the NK Studio app on this phone to start sending camera photos to this event.</p>
<a class="btn" href="${esc(appUrl)}">Open NK Studio app</a>
<ol><li>Pair the camera in Canon Camera Connect and turn on “Send to smartphone after shot”.</li>
<li>In the app, choose the folder Camera Connect saves photos into.</li>
<li>Press Start — every new photo uploads to the gallery automatically.</li></ol>`,
  );
}
