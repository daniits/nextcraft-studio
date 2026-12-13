"use client";
import { useEffect, useRef } from "react";

/**
 * USB barcode scanners "type" the code very fast (a few ms per key) and press Enter.
 * This catches such a burst wherever the cursor is on the page: the typed characters are taken back out of
 * whatever box had focus, the Enter is swallowed (so it doesn't click a button / submit a dialog), and
 * `onScan(code)` gets the barcode. Normal typing (slower) is not touched.
 *
 * Inputs that should receive a scan themselves (the product search box, a "Barcode" field) are marked with
 * `data-scan-target` and are left alone.
 */
export function useBarcodeScanner(onScan: (code: string) => void, opts: { enabled?: boolean; minLength?: number } = {}) {
  const { enabled = true, minLength = 4 } = opts;
  const cb = useRef(onScan);
  cb.current = onScan;

  useEffect(() => {
    if (!enabled) return;
    /** max gap between two scanner keystrokes (people type slower than this) */
    const MAX_GAP = 60;
    /** average gap of the whole burst must be below this */
    const MAX_AVG = 35;

    let chars: string[] = [];
    let first = 0;
    let last = 0;
    let target: HTMLInputElement | HTMLTextAreaElement | null = null;
    let before = "";

    const reset = () => {
      chars = [];
      target = null;
    };

    const editable = (el: Element | null): el is HTMLInputElement | HTMLTextAreaElement =>
      el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "file", "date"].includes(el.type));

    /** put the box back to what it had before the scan (React-controlled inputs need the native setter + input event) */
    const restore = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };

    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement;
      // boxes that want the raw scan (product search, barcode fields) handle it themselves
      if (active instanceof HTMLElement && active.closest("[data-scan-target]")) return reset();

      const now = performance.now();
      if (e.key === "Enter") {
        const n = chars.length;
        const fast = n >= minLength && (last - first) / Math.max(1, n - 1) <= MAX_AVG && now - last <= MAX_GAP * 2;
        if (fast) {
          e.preventDefault();
          e.stopPropagation();
          const code = chars.join("");
          if (target && document.contains(target)) restore(target, before);
          reset();
          cb.current(code);
          return;
        }
        reset();
        return;
      }
      if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey) return; // Shift is fine (capital letters)

      if (!chars.length || now - last > MAX_GAP) {
        // a new burst starts: remember the focused box and its text, to undo the scanner's typing later
        chars = [];
        first = now;
        target = editable(active) ? active : null;
        before = target?.value ?? "";
      }
      chars.push(e.key);
      last = now;
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled, minLength]);
}
