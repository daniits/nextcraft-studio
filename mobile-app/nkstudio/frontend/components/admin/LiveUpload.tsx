"use client";

import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import Dialog from "../Dialog";
import { IconCamera, IconCopy, IconRefresh } from "../Icons";
import { api } from "@/lib/admin-client";
import type { DashEvent } from "@/lib/dashboard-types";
import { copyText } from "./Events";
import { isInsideNkApp } from "@/lib/native";

/** "intent://start?…#Intent;scheme=nkstudiolive;…" → "nkstudiolive://start?…" */
const directAppUrl = (intentUrl: string) => `nkstudiolive://${intentUrl.slice("intent://".length).split("#Intent")[0]}`;

type LiveLink = { token: string; expiresAt: string; eventName: string; openUrl: string; appUrl: string };

/** Card in the uploader: send photos from the camera → phone (Camera Connect) → this event, automatically. */
export function LiveUploadCard({ event }: { event: DashEvent }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cam-live">
      <span className="cam-live__icon">
        <IconCamera />
      </span>
      <div className="cam-live__text">
        <p className="cam-live__title">Live Upload from camera</p>
        <p className="cam-live__hint">Every photo you shoot reaches {event.clientName}&rsquo;s QR gallery in seconds — via Canon Camera Connect and the NK Studio app on your phone.</p>
      </div>
      <button type="button" className="btn btn--gold btn--sm" onClick={() => setOpen(true)}>
        Start Live Upload
      </button>
      {open && <LiveUploadDialog event={event} onClose={() => setOpen(false)} />}
    </div>
  );
}

function LiveUploadDialog({ event, onClose }: { event: DashEvent; onClose: () => void }) {
  const [link, setLink] = useState<LiveLink | null>(null);
  const [error, setError] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api<LiveLink>("/api/live/token", { body: { eventId: event.id } })
      .then((l) => !cancelled && setLink(l))
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [event.id, round]);

  const isAndroid = typeof navigator !== "undefined" && /android/i.test(navigator.userAgent);
  // Inside the NK Studio app the intent:// form isn't understood — open the app's own link directly
  const openUrl = link && isInsideNkApp() ? directAppUrl(link.appUrl) : link?.appUrl;
  const expires = link ? new Date(link.expiresAt).toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "";

  return (
    <Dialog open onClose={onClose} labelledBy="live-title" className="adm-dialog live-dialog">
      <div className="live">
        <span className="adm-eyebrow">Live Upload</span>
        <h2 id="live-title" className="adm-panel__title">
          {event.clientName} · {event.eventType}
        </h2>

        {error ? (
          <p className="field__error">
            {error}{" "}
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setError("");
                setRound((r) => r + 1);
              }}
            >
              <IconRefresh /> Try again
            </button>
          </p>
        ) : !link ? (
          <p className="adm-muted">
            <span className="spinner" aria-hidden /> Creating a secure link…
          </p>
        ) : (
          <div className="live__body">
            <div className="live__qr">
              <QRCodeSVG value={link.openUrl} size={196} level="M" marginSize={2} bgColor="#FFFFFF" fgColor="#0A0A0A" />
              <p className="adm-muted">Scan with the phone that has Camera Connect</p>
            </div>
            <div className="live__steps">
              <ol>
                <li>
                  In <b>Canon Camera Connect</b>, pair the EOS RP and turn on <b>“Send to smartphone after shot”</b> in the camera&rsquo;s Wi‑Fi settings.
                </li>
                <li>
                  Scan this QR with that phone{isAndroid ? " (or tap the button below)" : ""} → <b>Open NK Studio app</b>.
                </li>
                <li>
                  In the app tap <b>Choose camera folder</b> and pick the folder Camera Connect saves into (usually <code>DCIM › EOS RP</code> or <code>Pictures</code>).
                </li>
                <li>
                  Press <b>Start</b>. New photos upload to this event automatically — guests see them in the QR gallery within seconds.
                </li>
              </ol>
              {isAndroid && (
                <a className="btn btn--gold" href={openUrl}>
                  Open in NK Studio app on this phone
                </a>
              )}
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => copyText(link.openUrl, "Live Upload link copied")}>
                <IconCopy /> Copy link
              </button>
              <p className="adm-note">
                Link works for this event only, until {expires}. Only photos taken after you press Start are uploaded; JPEG/HEIC only (RAW stays on the card).
              </p>
            </div>
          </div>
        )}

        <footer className="evq__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Done
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
