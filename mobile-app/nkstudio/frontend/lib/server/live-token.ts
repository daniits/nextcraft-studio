/**
 * Live Upload tokens — let the NK Studio Android app upload camera photos to ONE event
 * without a studio login inside the app.
 *
 * The studio creates a token from the admin dashboard (POST /api/live/token); the phone
 * receives it through a deep link and sends it as `Authorization: Bearer <token>` to
 * /api/upload/presigned and /api/photos/confirm. A token only works for its own event
 * and expires after LIVE_TOKEN_HOURS.
 *
 * Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(AUTH_SECRET, "live:" + payload))
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError, siteUrl } from "./api";

export const LIVE_TOKEN_HOURS = 24;

type Payload = { v: 1; s: string; e: string; x: number };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new ApiError(500, "AUTH_SECRET is not configured");
  return s;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(`live:${payload}`).digest("base64url");

export function createLiveToken(studioId: string, eventId: string, hours = LIVE_TOKEN_HOURS) {
  const expiresAt = Date.now() + hours * 3600_000;
  const payload = Buffer.from(JSON.stringify({ v: 1, s: studioId, e: eventId, x: expiresAt } satisfies Payload)).toString("base64url");
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(expiresAt) };
}

/** Returns the studio/event the token is for, or null if it's forged, malformed or expired. */
export function readLiveToken(token: string): { studioId: string; eventId: string; expiresAt: Date } | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Payload;
    if (p.v !== 1 || typeof p.s !== "string" || typeof p.e !== "string" || typeof p.x !== "number") return null;
    if (p.x < Date.now()) return null;
    return { studioId: p.s, eventId: p.e, expiresAt: new Date(p.x) };
  } catch {
    return null;
  }
}

const ANDROID_PACKAGE = "com.nkstudiofilms.app";

/** intent:// link → opens the app's LiveUploadActivity (scheme nkstudiolive://start?…). */
export function liveAppUrl({ token, eventId, eventName }: { token: string; eventId: string; eventName: string }) {
  const q = new URLSearchParams({ t: token, event: eventId, name: eventName, api: siteUrl() });
  // If the app (with Live Upload) isn't installed, Chrome opens this page instead of a Play Store "Item not found"
  const fallback = `${siteUrl()}/api/live/open?${new URLSearchParams({ t: token, app: "missing" })}`;
  return `intent://start?${q}#Intent;scheme=nkstudiolive;package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}
