import { z } from "zod";
import { ApiError, handle, ok, parseBody } from "@/lib/server/api";
import { getInvoice } from "@/lib/server/pos";
import { getSettings } from "@/lib/server/settings";
import { charsForWidth, expenseBillEscPos, expenseSlipEscPos, receiptEscPos, tagEscPos, testEscPos } from "@/lib/server/escpos";
import { prisma } from "@/lib/server/db";
import { listPrinters, rawPrint } from "@/lib/server/raw-print";
import { dataDir } from "@/lib/server/paths";
import fs from "node:fs";
import path from "node:path";

/** Installed Windows printers (works in the browser too, unlike the Electron-only list). */
export const GET = handle(async () => ok(await listPrinters()));

/**
 * Duplicate guard: the same document for the same invoice within this window is printed once,
 * whatever sent it twice (double click / Enter + click / two open windows). Saves paper.
 */
const DEDUPE_MS = 10_000;
const g = globalThis as unknown as { __printSeen?: Map<string, number> };
const seen = (g.__printSeen ??= new Map());

function logPrint(entry: Record<string, unknown>) {
  try {
    fs.appendFileSync(path.join(dataDir("logs"), "print.log"), JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
  } catch {
    /* logging must never break printing */
  }
}

/**
 * Silent ESC/POS printing straight to the thermal printer.
 * { jobs: [{ doc: "receipt" | "tag", invoiceId }, { doc: "test", target?: "receipt" | "tag" }] }
 */
export const POST = handle(async (req: Request) => {
  const { jobs, dryRun } = await parseBody(
    req,
    z.object({
      jobs: z
        .array(
          z.object({
            doc: z.enum(["receipt", "tag", "test", "expense", "expenseBill"]),
            invoiceId: z.number().int().positive().optional(),
            /** expense parchi */
            expenseId: z.number().int().positive().optional(),
            /** hisaab bill: the parchiyan to list */
            expenseIds: z.array(z.number().int().positive()).max(2000).optional(),
            target: z.enum(["receipt", "tag"]).optional(),
          }),
        )
        .min(1)
        .max(10),
      /** return the ESC/POS bytes (base64) instead of printing — for previews/debugging */
      dryRun: z.boolean().optional(),
    }),
  );
  const s = await getSettings();
  const receiptPrinter = s.receiptPrinter || undefined;
  // The tag goes to the receipt printer unless a separate tag printer is configured;
  // on the same printer it uses the same (full) paper width.
  const tagPrinter = s.tagPrinter || receiptPrinter;
  const receiptCols = charsForWidth(Number(s.receiptWidthMm) || 80, s.receiptChars);
  const tagCols = s.tagPrinter ? charsForWidth(Number(s.tagWidthMm) || 58) : receiptCols;

  // who asked (desktop app vs browser tab, which screen) — written to data/logs/print.log
  const source = /Electron/i.test(req.headers.get("user-agent") ?? "") ? "desktop-app" : "browser";
  const referer = (() => {
    try {
      return new URL(req.headers.get("referer") ?? "").pathname;
    } catch {
      return "";
    }
  })();

  const results: { doc: string; ok: boolean; printer?: string; error?: string; data?: string }[] = [];
  const send = async (buf: Buffer, printer: string | undefined, name: string) => {
    if (dryRun) {
      results.push({ doc: name, ok: true, printer, data: buf.toString("base64") });
      return null;
    }
    return rawPrint(buf, printer, name);
  };
  for (const job of jobs) {
    try {
      if (job.doc === "test") {
        const isTag = job.target === "tag";
        const cols = isTag ? tagCols : receiptCols;
        const printer = isTag ? tagPrinter : receiptPrinter;
        const used = await send(testEscPos(s, cols, printer ?? "Windows default"), printer, "Basit Oil Store - Test");
        if (used !== null) results.push({ doc: job.doc, ok: true, printer: used });
        continue;
      }

      // ---- Expense parchi / hisaab bill (receipt printer) ----
      if (job.doc === "expense" || job.doc === "expenseBill") {
        const ids = job.doc === "expense" ? (job.expenseId ? [job.expenseId] : []) : job.expenseIds ?? [];
        if (!ids.length) throw new ApiError(400, "expenseId(s) required");
        const key = `${job.doc}:${ids.join(",")}`;
        const last = seen.get(key);
        if (!dryRun && last && Date.now() - last < DEDUPE_MS) {
          results.push({ doc: job.doc, ok: true, printer: "skipped duplicate" });
          continue;
        }
        if (!dryRun) seen.set(key, Date.now());
        const rows = await prisma.expense.findMany({ where: { id: { in: ids } }, orderBy: [{ date: "asc" }, { id: "asc" }] });
        if (!rows.length) throw new ApiError(404, "Expense not found");
        const buf = job.doc === "expense" ? expenseSlipEscPos(rows[0], s, receiptCols) : expenseBillEscPos(rows, s, receiptCols);
        const used = await send(buf, receiptPrinter, job.doc === "expense" ? `Parchi ${rows[0].id}` : `Hisaab ${rows.length} parchi`);
        if (used !== null) {
          results.push({ doc: job.doc, ok: true, printer: used });
          logPrint({ doc: job.doc, expenseIds: ids, result: "PRINTED", printer: used, from: source, page: referer });
        }
        continue;
      }

      if (!job.invoiceId) throw new ApiError(400, "invoiceId is required");

      const key = `${job.doc}:${job.invoiceId}`;
      const last = seen.get(key);
      if (!dryRun && last && Date.now() - last < DEDUPE_MS) {
        logPrint({ doc: job.doc, invoiceId: job.invoiceId, result: "DUPLICATE_SKIPPED", from: source, page: referer });
        results.push({ doc: job.doc, ok: true, printer: "skipped duplicate" });
        continue;
      }
      if (!dryRun) seen.set(key, Date.now());

      const inv = await getInvoice(job.invoiceId);
      if (!inv) throw new ApiError(404, "Invoice not found");
      const used =
        job.doc === "receipt"
          ? await send(receiptEscPos(inv, s, receiptCols), receiptPrinter, `${inv.invoiceNo} receipt`)
          : await send(tagEscPos(inv, s, tagCols), tagPrinter, `${inv.invoiceNo} tag`);
      if (used !== null) {
        results.push({ doc: job.doc, ok: true, printer: used });
        logPrint({ doc: job.doc, invoiceId: job.invoiceId, invoiceNo: inv.invoiceNo, result: "PRINTED", printer: used, from: source, page: referer });
      }
    } catch (e) {
      if (job.invoiceId) seen.delete(`${job.doc}:${job.invoiceId}`); // allow a retry after a failure
      results.push({ doc: job.doc, ok: false, error: (e as Error).message });
      logPrint({ doc: job.doc, invoiceId: job.invoiceId, result: "ERROR", error: (e as Error).message, from: source, page: referer });
    }
  }
  return ok({ ok: results.every((r) => r.ok), results });
});
