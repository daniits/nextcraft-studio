import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { dataDir } from "./paths";
import { OWNER_PUBLIC_KEY } from "./owner-public-key";

/**
 * Paid WhatsApp message package.
 *
 * - Every message that really goes out uses 1 from the package (failed ones don't count).
 * - At the limit the queue stops; messages wait in MessageQueue until the package is renewed.
 * - A renewal is a code signed with the owner's private key ("Owner Panel", never in this repo).
 *   The owner sends it to the shop's WhatsApp (picked up in whatsapp.ts) or it is typed on the WhatsApp page.
 *   A code works for one shop id only, and only once: its time must be newer than the last code used.
 * - State is kept in the Setting table and in a file next to the database, so putting an old
 *   backup back doesn't bring used messages back. The limit is always read from the signed code itself.
 */

const FIRST_LIMIT = 1000;
const KEY = "waPackage";
const CODE = /BOS1-([A-Z0-9]{8})-([0-9]{1,6})-([0-9]{10})-([0-9A-F]{128})/;

interface Stored {
  shopId: string;
  used: number;
  /** last renewal code (null = still on the first package) */
  code: string | null;
}
interface Grant {
  code: string;
  shopId: string;
  limit: number;
  /** unix seconds the owner made the code */
  time: number;
}

export interface WaPackage {
  shopId: string;
  limit: number;
  used: number;
  remaining: number;
  renewedAt: string | null;
}

export class RenewError extends Error {}

/** Finds a renewal code in any text. null = no code, or not signed by the owner. */
export function readCode(text: string): Grant | null {
  const m = text.replace(/\s+/g, "").toUpperCase().match(CODE);
  if (!m) return null;
  const [code, shopId, limit, time, sig] = m;
  const signed = Buffer.from(`BOS1-${shopId}-${limit}-${time}`);
  const valid = crypto.verify("sha256", signed, { key: OWNER_PUBLIC_KEY, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "hex"));
  return valid && Number(limit) > 0 ? { code, shopId, limit: Number(limit), time: Number(time) } : null;
}

const newShopId = () => {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => abc[crypto.randomInt(abc.length)]).join("");
};

const stateFile = () => path.join(dataDir(), "wa-package.json");

function parse(raw: string | null | undefined): Stored | null {
  try {
    const v = JSON.parse(raw ?? "") as Partial<Stored>;
    if (typeof v.shopId !== "string" || !/^[A-Z0-9]{8}$/.test(v.shopId)) return null;
    return { shopId: v.shopId, used: Math.max(0, Math.floor(Number(v.used) || 0)), code: typeof v.code === "string" ? v.code : null };
  } catch {
    return null;
  }
}

function grantOf(s: Stored): Grant | null {
  const g = s.code ? readCode(s.code) : null;
  return g?.shopId === s.shopId ? g : null;
}

async function save(s: Stored, also: Prisma.PrismaPromise<unknown>[] = []) {
  const value = JSON.stringify(s);
  await prisma.$transaction([...also, prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } })]);
  try {
    fs.writeFileSync(stateFile(), value);
  } catch (e) {
    console.error("[wa-package] could not write file copy", e);
  }
}

async function load(): Promise<Stored> {
  const rawDb = (await prisma.setting.findUnique({ where: { key: KEY } }))?.value ?? null;
  const rawFile = fs.existsSync(stateFile()) ? fs.readFileSync(stateFile(), "utf8") : null;
  const db = parse(rawDb);
  const file = parse(rawFile);
  const shopId = db?.shopId ?? file?.shopId ?? newShopId();
  // the copy with the newest renewal wins; same renewal → the one with more messages used
  const best = [db, file]
    .filter((s): s is Stored => s?.shopId === shopId)
    .sort((a, b) => (grantOf(b)?.time ?? 0) - (grantOf(a)?.time ?? 0) || b.used - a.used)[0] ?? { shopId, used: 0, code: null };
  const value = JSON.stringify(best);
  if (value !== rawDb || value !== rawFile) await save(best);
  return best;
}

/** One change at a time (the worker counting and a renewal must not overwrite each other). */
const g = globalThis as unknown as { __waPackageLock?: Promise<unknown> };
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = (g.__waPackageLock ?? Promise.resolve()).then(fn, fn);
  g.__waPackageLock = run.catch(() => {});
  return run;
}

function view(s: Stored): WaPackage {
  const grant = grantOf(s);
  const limit = grant?.limit ?? FIRST_LIMIT;
  return {
    shopId: s.shopId,
    limit,
    used: s.used,
    remaining: Math.max(0, limit - s.used),
    renewedAt: grant ? new Date(grant.time * 1000).toISOString() : null,
  };
}

export const waPackage = () => locked(async () => view(await load()));

/** Count one sent message, in the same transaction as `also` (marking the message SENT). */
export const countSent = (also: Prisma.PrismaPromise<unknown>[]) =>
  locked(async () => {
    const s = await load();
    const next = { ...s, used: s.used + 1 };
    await save(next, also);
    return view(next);
  });

/** Apply a renewal code: counter back to 0 with the limit written in the code. */
export const renewPackage = (text: string) =>
  locked(async () => {
    const grant = readCode(text);
    if (!grant) throw new RenewError("Yeh code sahi nahi hai");
    const s = await load();
    if (grant.shopId !== s.shopId) throw new RenewError("Yeh code is dukaan ka nahi hai (Shop ID alag hai)");
    if (grant.time <= (grantOf(s)?.time ?? 0)) throw new RenewError("Yeh code pehle istemal ho chuka hai");
    const next = { shopId: s.shopId, used: 0, code: grant.code };
    await save(next);
    return view(next);
  });
