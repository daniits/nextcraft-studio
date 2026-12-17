import "server-only";
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import { prisma } from "./db";
import { dataDir } from "./paths";
import { bool, getSettings } from "./settings";
import { getInvoice } from "./pos";
import { buildInvoicePdf } from "@/lib/pdf";
import { shopLogo } from "@/lib/server/logo";
import { countSent, readCode, RenewError, renewPackage, waPackage } from "./wa-package";

/**
 * WhatsApp via Baileys + persistent MessageQueue.
 *
 * - Messages are written to MessageQueue first (inside the checkout transaction), so nothing
 *   is lost when the internet or WhatsApp is down. The worker sends them once connected.
 * - One message at a time with a configurable gap (default 15 s) to avoid bans.
 * - Failed sends retry up to MAX_ATTEMPTS with back-off, then become FAILED (retry from Settings).
 * - Sending stops when the paid message package is used up (wa-package.ts) and goes on after a renewal.
 */

type Status = "DISCONNECTED" | "CONNECTING" | "QR" | "CONNECTED" | "LOGGED_OUT";
type Sock = Awaited<ReturnType<typeof createSocket>>;

const MAX_ATTEMPTS = 3;
/** a send that takes longer than this means the connection is dead (it would otherwise hang forever) */
const SEND_TIMEOUT_MS = 60_000;
const LOOKUP_TIMEOUT_MS = 20_000;

/** %APPDATA%\Basit Oil Store\logs\whatsapp.log — what happened, to find problems on the shop's PC */
export function waLog(line: string) {
  try {
    const file = path.join(dataDir("logs"), "whatsapp.log");
    if (fs.existsSync(file) && fs.statSync(file).size > 1_000_000) fs.renameSync(file, file + ".old");
    fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
  } catch {
    /* logging must never break sending */
  }
}

class TimeoutError extends Error {}
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new TimeoutError(`${what}: ${Math.round(ms / 1000)}s mein jawab nahi aaya (internet / connection)`)), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

interface WAState {
  status: Status;
  qr: string | null;
  qrDataUrl: string | null;
  me: { id: string; name?: string } | null;
  lastError: string | null;
  sock: Sock | null;
  reconnectTimer: NodeJS.Timeout | null;
  reconnectAttempts: number;
  workerTimer: NodeJS.Timeout | null;
  workerBusy: boolean;
  lastSentAt: number;
  manualStop: boolean;
}

const g = globalThis as unknown as { __wa?: WAState };
const S: WAState = (g.__wa ??= {
  status: "DISCONNECTED",
  qr: null,
  qrDataUrl: null,
  me: null,
  lastError: null,
  sock: null,
  reconnectTimer: null,
  reconnectAttempts: 0,
  workerTimer: null,
  workerBusy: false,
  lastSentAt: 0,
  manualStop: false,
});

const authDir = () => dataDir("wa-auth");
export const hasSession = () => fs.existsSync(path.join(authDir(), "creds.json"));

async function createSocket() {
  const baileys = await import("@whiskeysockets/baileys");
  const pino = (await import("pino")).default;
  const { state, saveCreds } = await baileys.useMultiFileAuthState(authDir());

  let version: [number, number, number] | undefined;
  try {
    version = (await baileys.fetchLatestBaileysVersion()).version;
  } catch {
    /* offline: use bundled default */
  }

  const sock = baileys.makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    logger: pino({ level: "silent" }),
    browser: baileys.Browsers.windows("Desktop"),
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });

  sock.ev.on("creds.update", saveCreds);
  // Only looks for the owner's signed renewal code; every other incoming message is ignored and not kept.
  sock.ev.on("messages.upsert", async ({ messages }) => {
    for (const m of messages) {
      const content = baileys.normalizeMessageContent(m.message);
      const text = content?.conversation ?? content?.extendedTextMessage?.text;
      if (!text || !readCode(text)) continue;
      try {
        const pkg = await renewPackage(text);
        waLog(`package renewed (WhatsApp code): ${pkg.limit} messages`);
        kickQueue();
        if (m.key.remoteJid) {
          await withTimeout(sock.sendMessage(m.key.remoteJid, { text: `✅ Package renew ho gaya: ${pkg.limit} messages (Shop ID ${pkg.shopId})` }), SEND_TIMEOUT_MS, "Renew ka jawab");
        }
      } catch (e) {
        waLog(`renewal code from WhatsApp: ${(e as Error).message}`);
        if (!(e instanceof RenewError)) console.error("[wa] renewal", e);
      }
    }
  });
  sock.ev.on("connection.update", async (u) => {
    if (u.connection) waLog(`connection: ${u.connection}${u.lastDisconnect?.error ? ` (${u.lastDisconnect.error.message})` : ""}`);
    if (u.qr) {
      S.status = "QR";
      S.qr = u.qr;
      S.qrDataUrl = await QRCode.toDataURL(u.qr, { margin: 1, width: 300 });
    }
    if (u.connection === "open") {
      S.status = "CONNECTED";
      S.qr = S.qrDataUrl = null;
      S.lastError = null;
      S.reconnectAttempts = 0;
      S.me = sock.user ? { id: sock.user.id, name: sock.user.name } : null;
      console.log("[wa] connected as", S.me?.id);
      waLog(`connected as ${S.me?.id}`);
      kickQueue();
    }
    if (u.connection === "close") {
      const code = (u.lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
      S.sock = null;
      S.me = null;
      if (code === baileys.DisconnectReason.loggedOut) {
        S.status = "LOGGED_OUT";
        S.lastError = "Logged out from phone. Scan the QR code again.";
        fs.rmSync(authDir(), { recursive: true, force: true });
        return;
      }
      S.status = "DISCONNECTED";
      S.lastError = u.lastDisconnect?.error?.message ?? null;
      if (code === baileys.DisconnectReason.connectionReplaced) {
        // the same linked session opened somewhere else: reconnecting would just kick each other out in a loop
        S.lastError = "Yahi WhatsApp kisi aur computer / app par khul gaya. Yahan dobara jorne ke liye Connect dabayein.";
        S.manualStop = true;
        waLog("connection replaced by another device; not reconnecting");
        return;
      }
      if (!S.manualStop) scheduleReconnect(code === baileys.DisconnectReason.restartRequired ? 500 : undefined);
    }
  });
  return sock;
}

function scheduleReconnect(delay?: number) {
  if (S.reconnectTimer) return;
  // 5s, 10s, 20s ... capped at 2 min (handles internet outages)
  const wait = delay ?? Math.min(120_000, 5000 * 2 ** S.reconnectAttempts++);
  S.reconnectTimer = setTimeout(() => {
    S.reconnectTimer = null;
    connectWhatsApp().catch((e) => console.error("[wa] reconnect failed", e));
  }, wait);
}

export async function connectWhatsApp() {
  if (S.sock || S.status === "CONNECTING") return;
  S.manualStop = false;
  S.status = "CONNECTING";
  try {
    S.sock = await createSocket();
  } catch (e) {
    S.status = "DISCONNECTED";
    S.lastError = (e as Error).message;
    waLog(`connect failed: ${S.lastError}`);
    scheduleReconnect();
  }
}

/** Drop a connection that stopped answering; the close event reconnects it. */
function restartSocket(reason: string) {
  waLog(`restarting connection: ${reason}`);
  const sock = S.sock;
  S.sock = null;
  S.status = "DISCONNECTED";
  S.lastError = reason;
  try {
    sock?.end(new Error(reason));
  } catch {
    /* already closed */
  }
  scheduleReconnect(3000);
}

export async function logoutWhatsApp() {
  S.manualStop = true;
  if (S.reconnectTimer) clearTimeout(S.reconnectTimer);
  S.reconnectTimer = null;
  try {
    await S.sock?.logout();
  } catch {
    S.sock?.end(undefined);
  }
  S.sock = null;
  S.status = "LOGGED_OUT";
  S.qr = S.qrDataUrl = null;
  S.me = null;
  fs.rmSync(authDir(), { recursive: true, force: true });
}

export function whatsappStatus() {
  return { status: S.status, qrDataUrl: S.qrDataUrl, me: S.me, lastError: S.lastError, hasSession: hasSession() };
}

// ---------------------------------------------------------------------------
// Queue worker
// ---------------------------------------------------------------------------

const jidOf = (phone: string) => `${phone.replace(/\D/g, "")}@s.whatsapp.net`;

async function sendOne(sock: Sock, msg: { id: number; phone: string; type: string; body: string; invoiceId: number | null }) {
  let jid = jidOf(msg.phone);
  // "is this number on WhatsApp?" — only a clear "no" fails the message; a failed lookup still tries to send
  try {
    const [found] = (await withTimeout(sock.onWhatsApp(jid), LOOKUP_TIMEOUT_MS, "Number check")) ?? [];
    if (found && found.exists === false) throw Object.assign(new Error(`${msg.phone} WhatsApp par nahi hai`), { permanent: true });
    if (found?.jid) jid = found.jid;
  } catch (e) {
    if ((e as { permanent?: boolean }).permanent || e instanceof TimeoutError) throw e;
    waLog(`lookup failed for ${msg.phone}, sending anyway: ${(e as Error).message}`);
  }

  if (msg.type === "BILL" && msg.invoiceId) {
    const invoice = await getInvoice(msg.invoiceId);
    if (invoice) {
      const settings = await getSettings();
      const pdf = buildInvoicePdf(invoice, { ...settings, logo: shopLogo() });
      const buffer = Buffer.from(pdf.output("arraybuffer"));
      await withTimeout(sock.sendMessage(jid, {
        document: buffer,
        mimetype: "application/pdf",
        fileName: `${invoice.invoiceNo}.pdf`,
        caption: msg.body,
      }), SEND_TIMEOUT_MS, "PDF bill bhejna");
      return;
    }
  }
  await withTimeout(sock.sendMessage(jid, { text: msg.body }), SEND_TIMEOUT_MS, "Message bhejna");
}

async function processQueue() {
  if (S.workerBusy) return;
  S.workerBusy = true;
  try {
    const settings = await getSettings();
    if (!bool(settings.waEnabled)) return;
    const gapMs = Math.max(5, Number(settings.waDelaySeconds) || 15) * 1000;

    while (S.status === "CONNECTED" && S.sock) {
      if ((await waPackage()).remaining <= 0) break; // package used up: messages wait for the renewal
      const msg = await prisma.messageQueue.findFirst({
        where: { status: "PENDING", scheduledAt: { lte: new Date() } },
        orderBy: [{ scheduledAt: "asc" }, { id: "asc" }],
      });
      if (!msg) break;

      const wait = S.lastSentAt + gapMs - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (S.status !== "CONNECTED" || !S.sock) break;

      await prisma.messageQueue.update({ where: { id: msg.id }, data: { status: "SENDING", attempts: { increment: 1 } } });
      try {
        await sendOne(S.sock, msg);
        const pkg = await countSent([
          prisma.messageQueue.update({ where: { id: msg.id }, data: { status: "SENT", sentAt: new Date(), lastError: null } }),
        ]);
        waLog(`sent #${msg.id} ${msg.type} to ${msg.phone} (${pkg.used}/${pkg.limit})`);
        if (pkg.remaining <= 0) waLog(`package used up (${pkg.limit} messages): sending stopped until it is renewed`);
      } catch (e) {
        const err = e as Error & { permanent?: boolean };
        const timedOut = e instanceof TimeoutError;
        const attempts = msg.attempts + 1;
        // a timeout is the connection's fault, not the message's: don't use up its tries
        const giveUp = !timedOut && (err.permanent || attempts >= MAX_ATTEMPTS);
        waLog(`send #${msg.id} to ${msg.phone} failed (try ${attempts}): ${err.message}`);
        await prisma.messageQueue.update({
          where: { id: msg.id },
          data: {
            status: giveUp ? "FAILED" : "PENDING",
            lastError: err.message?.slice(0, 500),
            ...(timedOut ? { attempts: msg.attempts } : {}),
            scheduledAt: new Date(Date.now() + (timedOut ? 10_000 : 60_000 * attempts)),
          },
        });
        if (timedOut) {
          restartSocket(err.message);
          break;
        }
      } finally {
        S.lastSentAt = Date.now();
      }
    }
  } catch (e) {
    console.error("[wa] queue error", e);
    waLog(`queue error: ${(e as Error).message}`);
  } finally {
    S.workerBusy = false;
  }
}

/** Nudge the worker (e.g. right after checkout). */
export function kickQueue() {
  setTimeout(() => void processQueue(), 250);
}

export async function startWhatsAppService() {
  // Anything stuck in SENDING from a crash goes back to the queue.
  await prisma.messageQueue.updateMany({ where: { status: "SENDING" }, data: { status: "PENDING" } });
  if (!S.workerTimer) S.workerTimer = setInterval(() => void processQueue(), 20_000);
  // every minute: linked but not connected and nothing already trying → connect again
  setInterval(async () => {
    try {
      const st = await getSettings();
      if (bool(st.waEnabled) && hasSession() && !S.sock && !S.manualStop && !S.reconnectTimer && S.status !== "CONNECTING") {
        waLog("watchdog: not connected, reconnecting");
        await connectWhatsApp();
      }
    } catch {
      /* next minute */
    }
  }, 60_000);
  const settings = await getSettings();
  waLog(`service start: enabled=${settings.waEnabled} session=${hasSession()}`);
  if (bool(settings.waEnabled) && hasSession()) await connectWhatsApp();
}
