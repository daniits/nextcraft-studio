"use client";

import { useEffect, useRef, useState } from "react";
import Dialog from "./Dialog";
import { IconLock, IconQr, IconWhatsApp } from "./Icons";
import { SITE, whatsappLink } from "@/lib/config";
import { DEMO_EVENT, type GalleryEvent } from "@/lib/demo-store";
import { GalleryError, verifyPin } from "@/lib/gallery-client";

type Props = {
  open: boolean;
  prefill: string;
  onClose: () => void;
  onSuccess: (event: GalleryEvent) => void;
};

type Status = "idle" | "checking" | "error" | "success";

const LEN = 6;

export default function PinModal({ open, prefill, onClose, onSuccess }: Props) {
  const [digits, setDigits] = useState<string[]>(Array(LEN).fill(""));
  const [status, setStatus] = useState<Status>("idle");
  const [errorText, setErrorText] = useState("");
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const timer = useRef<number | undefined>(undefined);

  const verify = async (pin: string) => {
    setStatus("checking");
    window.clearTimeout(timer.current);
    const succeed = (event: GalleryEvent) => {
      setStatus("success");
      timer.current = window.setTimeout(() => onSuccess(event), 600);
    };

    // Built-in demo gallery
    if (pin === SITE.demoPin) {
      timer.current = window.setTimeout(() => succeed(DEMO_EVENT), 650);
      return;
    }

    try {
      const live = await verifyPin(pin);
      succeed({ pin, title: `${live.event.clientName} — ${live.event.eventType}`, place: live.event.venue, live });
    } catch (err) {
      const e = err as GalleryError;
      setErrorText(e.status === 404 ? "No event found for this PIN. Please check your QR card." : e.message);
      setStatus("error");
    }
  };

  // Reset (or prefill from a scanned QR) every time the modal opens
  useEffect(() => {
    if (!open) return;
    const start = /^\d{6}$/.test(prefill) ? prefill.split("") : Array(LEN).fill("");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset form state when the dialog opens
    setDigits(start);
    setStatus("idle");
    const t = window.setTimeout(() => {
      if (start.every(Boolean)) verify(start.join(""));
      else inputs.current[0]?.focus();
    }, 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefill]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setAt = (i: number, value: string) => {
    const next = [...digits];
    next[i] = value;
    setDigits(next);
    if (status === "error") setStatus("idle");
    if (next.every(Boolean)) verify(next.join(""));
  };

  const handleChange = (i: number, raw: string) => {
    const clean = raw.replace(/\D/g, "");
    if (!clean) return setAt(i, "");
    if (clean.length > 1) return fillFrom(i, clean);
    setAt(i, clean);
    if (i < LEN - 1) inputs.current[i + 1]?.focus();
  };

  const fillFrom = (start: number, str: string) => {
    const next = [...digits];
    let j = start;
    for (const ch of str) {
      if (j >= LEN) break;
      next[j++] = ch;
    }
    setDigits(next);
    inputs.current[Math.min(j, LEN - 1)]?.focus();
    if (status === "error") setStatus("idle");
    if (next.every(Boolean)) verify(next.join(""));
  };

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      e.preventDefault();
      const next = [...digits];
      next[i - 1] = "";
      setDigits(next);
      inputs.current[i - 1]?.focus();
    } else if (e.key === "ArrowLeft" && i > 0) {
      inputs.current[i - 1]?.focus();
    } else if (e.key === "ArrowRight" && i < LEN - 1) {
      inputs.current[i + 1]?.focus();
    }
  };

  const busy = status === "checking" || status === "success";

  return (
    <Dialog open={open} onClose={onClose} labelledBy="pin-title" className="pin-dialog">
      <div className="pin">
        <div className="pin__badge">
          <IconQr />
        </div>
        <h2 id="pin-title" className="pin__title">
          Enter Event PIN
        </h2>
        <p className="pin__text">
          Type the 6-digit PIN printed on your event QR card to open your private gallery.
        </p>

        <form
          className={`pin__form ${status === "error" ? "is-error" : ""} ${status === "success" ? "is-success" : ""}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (digits.every(Boolean)) verify(digits.join(""));
          }}
        >
          <div className="pin__boxes" role="group" aria-label="6-digit event PIN">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  inputs.current[i] = el;
                }}
                className="pin__box"
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                pattern="[0-9]*"
                maxLength={LEN}
                aria-label={`Digit ${i + 1}`}
                value={d}
                disabled={busy}
                onChange={(e) => handleChange(i, e.target.value)}
                onKeyDown={(e) => handleKey(i, e)}
                onFocus={(e) => e.target.select()}
                onPaste={(e) => {
                  e.preventDefault();
                  fillFrom(i, e.clipboardData.getData("text").replace(/\D/g, ""));
                }}
              />
            ))}
          </div>

          <p className="pin__status" role="status" aria-live="polite">
            {status === "checking" && "Verifying your PIN…"}
            {status === "success" && "Access granted — opening your gallery"}
            {status === "error" && errorText}
            {status === "idle" && (
              <>
                <IconLock className="pin__lock" /> Your photos are private to your family
              </>
            )}
          </p>

          <button type="submit" className="btn btn--gold btn--block" disabled={busy || !digits.every(Boolean)}>
            {status === "checking" ? <span className="spinner" aria-hidden /> : null}
            Unlock Gallery
          </button>
        </form>

        <div className="pin__foot">
          <span>
            Demo PIN: <button type="button" className="pin__demo" onClick={() => fillFrom(0, SITE.demoPin)}>{SITE.demoPin}</button>
          </span>
          <a
            href={whatsappLink("Assalam o Alaikum NK Studio, I need help with my event gallery PIN.")}
            target="_blank"
            rel="noopener noreferrer"
          >
            <IconWhatsApp /> Lost your PIN?
          </a>
        </div>
      </div>
    </Dialog>
  );
}
