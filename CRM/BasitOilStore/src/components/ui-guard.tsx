"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Radix dialogs set `pointer-events: none` on <body> while open. When one dialog closes and another
 * opens in the same moment (e.g. POS "Confirm" → "Sale complete"), it is sometimes never removed and
 * the whole app stops taking clicks. This watches <body> and clears it whenever no dialog is open.
 */
function useUnstickPointerEvents() {
  useEffect(() => {
    const anyOpen = () => !!document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
    const fix = () => {
      if (document.body.style.pointerEvents === "none" && !anyOpen()) document.body.style.pointerEvents = "";
    };
    let t: ReturnType<typeof setTimeout> | undefined;
    const obs = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(fix, 400); // after close animations
    });
    obs.observe(document.body, { attributes: true, attributeFilter: ["style"], childList: true });
    const iv = setInterval(fix, 1500); // fallback
    return () => {
      obs.disconnect();
      clearTimeout(t);
      clearInterval(iv);
    };
  }, []);
}

// ---- in-app confirm (Windows' confirm() box breaks keyboard input in Electron afterwards) ----
type Ask = { message: string; okLabel?: string; danger?: boolean; resolve: (ok: boolean) => void };
let show: ((a: Ask) => void) | null = null;

/** In-app replacement for window.confirm(). */
export function askConfirm(message: string, opts: { okLabel?: string; danger?: boolean } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    if (show) show({ message, ...opts, resolve });
    else resolve(false);
  });
}

export function UiGuard() {
  useUnstickPointerEvents();
  const [ask, setAsk] = useState<Ask | null>(null);

  useEffect(() => {
    show = setAsk;
    return () => {
      show = null;
    };
  }, []);

  const close = (ok: boolean) => {
    ask?.resolve(ok);
    setAsk(null);
  };

  return (
    <Dialog open={!!ask} onOpenChange={(o) => !o && close(false)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Pakka?</DialogTitle>
          <DialogDescription className="whitespace-pre-line text-base text-foreground">{ask?.message}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
          <Button variant={ask?.danger === false ? "default" : "destructive"} autoFocus onClick={() => close(true)}>
            {ask?.okLabel ?? "Haan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
