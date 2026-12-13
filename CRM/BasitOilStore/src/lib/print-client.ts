"use client";
/**
 * Printing bridge.
 *  - Desktop (Electron): window.basit.print() → hidden window → silent print to the named
 *    thermal printer, page height auto-measured for roll paper.
 *  - Browser (dev): hidden iframe + window.print() dialog.
 * Print pages set `window.__PRINT_READY = true` once fully rendered (barcodes drawn etc.).
 */
import { api } from "./api-client";

export interface PrintJob {
  /** app-relative path, e.g. /print/receipt/12 */
  path: string;
  printer?: string;
  widthMm: number;
  /** fixed page height (labels). Omit for roll paper → measured from content. */
  heightMm?: number;
  silent?: boolean;
  copies?: number;
}

declare global {
  interface Window {
    basit?: {
      isDesktop: boolean;
      print: (job: PrintJob & { url: string }) => Promise<{ ok: boolean; error?: string }>;
      listPrinters: () => Promise<{ name: string; displayName: string; isDefault: boolean }[]>;
    };
    __PRINT_READY?: boolean;
  }
}

export const isDesktop = () => typeof window !== "undefined" && !!window.basit?.isDesktop;

let settingsCache: { at: number; data: Record<string, string> } | null = null;
async function printSettings() {
  if (!settingsCache || Date.now() - settingsCache.at > 30_000)
    settingsCache = { at: Date.now(), data: await api<Record<string, string>>("/api/settings") };
  return settingsCache.data;
}

function iframePrint(path: string): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    Object.assign(iframe.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });
    iframe.src = path;
    const started = Date.now();
    const done = (r: { ok: boolean; error?: string }) => {
      setTimeout(() => iframe.remove(), 2000);
      resolve(r);
    };
    iframe.onload = () => {
      const poll = () => {
        const w = iframe.contentWindow;
        if (w?.__PRINT_READY) {
          w.focus();
          w.print();
          done({ ok: true });
        } else if (Date.now() - started > 10_000) done({ ok: false, error: "Print page did not become ready" });
        else setTimeout(poll, 100);
      };
      poll();
    };
    document.body.appendChild(iframe);
  });
}

export async function printJob(job: PrintJob) {
  if (isDesktop()) return window.basit!.print({ ...job, url: new URL(job.path, window.location.origin).toString() });
  return iframePrint(job.path);
}

type RawResult = { ok: boolean; results: { doc: string; ok: boolean; printer?: string; error?: string }[] };

type RawJob = {
  doc: "receipt" | "tag" | "test" | "expense" | "expenseBill";
  invoiceId?: number;
  expenseId?: number;
  expenseIds?: number[];
  target?: "receipt" | "tag";
};

/** Expense parchi (e.g. chai slip) on the receipt printer. */
export const printExpenseSlip = (expenseId: number) => rawPrint([{ doc: "expense", expenseId }]);
/** Hisaab bill listing parchiyan + total (paid or unpaid). */
export const printExpenseBill = (expenseIds: number[]) => rawPrint([{ doc: "expenseBill", expenseIds }]);

/** ESC/POS straight to the thermal printer via the local server (silent, works in browser too). */
async function rawPrint(jobs: RawJob[]) {
  try {
    const r = await api<RawResult>("/api/print", { body: { jobs } });
    const failed = r.results.find((x) => !x.ok);
    return failed ? { ok: false, error: failed.error } : { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export const isRawMode = (s: Record<string, string>) => (s.printMode || "RAW") === "RAW";

export async function printTest(target: "receipt" | "tag" = "receipt") {
  return rawPrint([{ doc: "test", target }]);
}

export async function printReceipt(invoiceId: number) {
  const s = await printSettings();
  if (isRawMode(s)) return rawPrint([{ doc: "receipt", invoiceId }]);
  return printJob({
    path: `/print/receipt/${invoiceId}`,
    printer: s.receiptPrinter || undefined,
    widthMm: Number(s.receiptWidthMm) || 80,
    silent: s.silentPrint === "true",
  });
}

export async function printServiceTag(invoiceId: number) {
  const s = await printSettings();
  if (isRawMode(s)) return rawPrint([{ doc: "tag", invoiceId }]);
  return printJob({
    path: `/print/tag/${invoiceId}`,
    printer: s.tagPrinter || s.receiptPrinter || undefined,
    widthMm: Number(s.tagWidthMm) || 58,
    silent: s.silentPrint === "true",
  });
}

/** items: [{ id, copies }] */
export async function printLabels(items: { id: number; copies: number }[]) {
  const s = await printSettings();
  return printJob({
    path: `/print/labels?items=${items.map((i) => `${i.id}:${i.copies}`).join(",")}`,
    printer: s.labelPrinter || undefined,
    widthMm: Number(s.labelWidthMm) || 50,
    heightMm: Number(s.labelHeightMm) || 25,
    silent: s.silentPrint === "true",
  });
}

export function invalidatePrintSettings() {
  settingsCache = null;
}
