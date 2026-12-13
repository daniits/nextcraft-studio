/**
 * Shared helpers for /api route handlers: JSON responses (BigInt-safe), validation,
 * tenant guard, CORS for the public gallery endpoints.
 */
import { NextResponse, connection } from "next/server";
import type { ZodType } from "zod";
import { auth } from "@/auth";
import { Prisma } from "@/generated/prisma/client";

/** Thrown inside handlers to short-circuit with an HTTP error. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** JSON.stringify can't handle BigInt — send byte counts as numbers (safe up to 9 PB). */
function replacer(_key: string, value: unknown) {
  return typeof value === "bigint" ? Number(value) : value;
}

export function json(data: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  if (!headers.has("Cache-Control")) headers.set("Cache-Control", "no-store");
  return new NextResponse(JSON.stringify(data, replacer), { ...init, headers });
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ApiError(
      422,
      "Validation failed",
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}

/**
 * Tenant guard. Returns the signed-in studio's id — EVERY dashboard query must filter by it.
 */
export async function requireStudio() {
  const session = await auth();
  const studioId = session?.user?.studioId;
  if (!studioId) throw new ApiError(401, "Sign in required");
  return { studioId, session };
}

/**
 * Upload guard: the signed-in studio (dashboard), OR the Android app's Live Upload token
 * (`Authorization: Bearer …`), which is only valid for its own event.
 */
export async function requireUploader(req: Request, eventId: string) {
  const header = req.headers.get("authorization") ?? "";
  if (header.toLowerCase().startsWith("bearer ")) {
    const { readLiveToken } = await import("./live-token");
    const live = readLiveToken(header.slice(7).trim());
    if (!live) throw new ApiError(401, "Live Upload link has expired — start a new one from the dashboard");
    if (live.eventId !== eventId) throw new ApiError(403, "This Live Upload link is for a different event");
    return { studioId: live.studioId };
  }
  const { studioId } = await requireStudio();
  return { studioId };
}

/** Wraps a handler: converts ApiError / Prisma errors into clean JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>, opts: { cors?: boolean } = {}) {
  return async (...args: A): Promise<Response> => {
    const req = args[0] as Request;
    let res: Response;
    // API responses are always per-request (auth, live data) — never prerender them at build time.
    await connection();
    try {
      res = await fn(...args);
    } catch (err) {
      res = errorResponse(err);
    }
    if (opts.cors) applyCors(req, res.headers);
    return res;
  };
}

function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return json({ error: err.message, ...(err.details ? { details: err.details } : {}) }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2025") return json({ error: "Not found" }, { status: 404 });
    if (err.code === "P2002") return json({ error: "Already exists" }, { status: 409 });
  }
  console.error("[api] unexpected error", err);
  return json({ error: "Something went wrong" }, { status: 500 });
}

/* ---------------- CORS (public gallery endpoints only) ---------------- */

/** The website itself, the Android app (Capacitor) and local dev may call the public gallery API. */
function allowedOrigins() {
  const extra = (process.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return new Set([
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.nkstudiorjp.com",
    "https://www.nkstudiorjp.com",
    "https://nkstudiorjp.com",
    "https://nk-studio-films.vercel.app", // old address — still served by Vercel
    "https://localhost", // Capacitor Android
    "capacitor://localhost", // Capacitor iOS
    "http://localhost:3000",
    ...extra,
  ]);
}

function applyCors(req: Request, headers: Headers) {
  const origin = req.headers.get("origin");
  if (origin && allowedOrigins().has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "POST, PATCH, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type");
    headers.set("Access-Control-Max-Age", "86400");
  }
}

export function preflight(req: Request) {
  const res = new NextResponse(null, { status: 204 });
  applyCors(req, res.headers);
  return res;
}

/* ---------------- Misc ---------------- */

export function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.nkstudiorjp.com").replace(/\/+$/, "");
}

/** "0300-1234567" / "+92 300 1234567" / "3001234567" -> "923001234567" */
export function normalizePkPhone(raw: string | null | undefined) {
  let d = (raw ?? "").replace(/\D/g, "");
  if (d.startsWith("0092")) d = d.slice(2);
  else if (d.startsWith("0")) d = "92" + d.slice(1);
  else if (d.length === 10 && d.startsWith("3")) d = "92" + d;
  return d;
}

/** Storage allowance per plan. */
const GB = BigInt(1024 ** 3);
export const PLAN_LIMIT_BYTES: Record<"FREE" | "PRO" | "ENTERPRISE", bigint> = {
  FREE: BigInt(5) * GB, // 5 GB
  PRO: BigInt(250) * GB, // 250 GB
  ENTERPRISE: BigInt(1024) * GB, // 1 TB
};
