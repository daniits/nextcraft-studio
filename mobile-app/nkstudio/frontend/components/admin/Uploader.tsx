"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, uploadPhotos } from "@/lib/admin-client";
import { balanceOf, formatBytes, pkr, timeAgo } from "@/lib/admin-data";
import type { DashEvent, DashFavorite } from "@/lib/dashboard-types";
import { IconCopy, IconDroplet, IconHeart, IconImage, IconLock, IconTrash, IconUpload } from "../Icons";
import { copyText } from "./Events";
import { LiveUploadCard } from "./LiveUpload";
import { Badge, Panel, Toggle, notify, useNow } from "./ui";

type Item = { id: string; file: File; url: string | null; ext: string; progress: number; state: "queued" | "uploading" | "done" | "error"; error?: string };

const RAW_EXT = ["cr2", "cr3", "nef", "arw", "dng", "raf", "orf", "rw2", "heic", "heif"];
const ACCEPT = "image/*," + RAW_EXT.map((e) => "." + e).join(",");
const MAX_BYTES = 200 * 1024 * 1024;

/* ======================= Raw drag-and-drop uploader (→ Cloudflare R2) ======================= */
export function RawUploader({
  events,
  studioName,
  eventId,
  onEventChange,
  onUploaded,
  reload,
}: {
  events: DashEvent[];
  studioName: string;
  /** Selected event (shared with the Event Gallery below) */
  eventId: string;
  onEventChange: (id: string) => void;
  onUploaded: () => void;
  reload: () => Promise<void>;
}) {
  const targets = useMemo(() => events.slice().sort((a, b) => b.eventDate.localeCompare(a.eventDate)), [events]);
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const [running, setRunning] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);

  const target = events.find((e) => e.id === eventId) ?? null;
  const due = target ? balanceOf(target) : 0;

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const next: Item[] = [];
    let skipped = 0;
    for (const f of Array.from(list)) {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      const isRaw = RAW_EXT.includes(ext);
      if ((!f.type.startsWith("image/") && !isRaw) || f.size > MAX_BYTES) {
        skipped++;
        continue;
      }
      const url = !isRaw && f.type.startsWith("image/") ? URL.createObjectURL(f) : null;
      if (url) urls.current.push(url);
      next.push({ id: `${f.name}-${f.size}-${f.lastModified}`, file: f, url, ext: ext.toUpperCase(), progress: 0, state: "queued" });
    }
    if (skipped) notify(`${skipped} file${skipped > 1 ? "s" : ""} skipped — only photos/RAW up to 200 MB`);
    setItems((cur) => [...cur, ...next.filter((n) => !cur.some((c) => c.id === n.id))]);
  };

  const update = (index: number, patch: Partial<Item>) => setItems((cur) => cur.map((it, i) => (i === index ? { ...it, ...patch } : it)));

  const start = async () => {
    if (!target) return notify("Create an event first");
    const queue = items.map((it, i) => ({ it, i })).filter(({ it }) => it.state === "queued" || it.state === "error");
    if (!queue.length) return;
    setRunning(true);
    queue.forEach(({ i }) => update(i, { state: "uploading", progress: 0, error: undefined }));
    try {
      const { saved, errors } = await uploadPhotos(
        target.id,
        queue.map(({ it }) => it.file),
        (qi, loaded, total) => update(queue[qi].i, { progress: Math.min(99, (loaded / total) * 100) }),
        (qi, ok, err) => update(queue[qi].i, ok ? { state: "done", progress: 100 } : { state: "error", error: err }),
      );
      notify(errors.length ? `${saved} uploaded · ${errors.length} failed` : `${saved} photo${saved === 1 ? "" : "s"} live in ${target.clientName}'s gallery`);
    } catch (e) {
      queue.forEach(({ i }) => update(i, { state: "error", error: (e as Error).message }));
      notify((e as Error).message);
    } finally {
      setRunning(false);
      onUploaded();
      void reload();
    }
  };

  const setFlag = async (key: "autoWatermark" | "lockDownloads", value: boolean) => {
    if (!target) return;
    try {
      await api("/api/events", { method: "PATCH", body: { id: target.id, [key]: value } });
      await reload();
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const clearDone = () =>
    setItems((cur) => {
      cur.filter((x) => x.state === "done" && x.url).forEach((x) => URL.revokeObjectURL(x.url!));
      return cur.filter((x) => x.state !== "done");
    });

  const total = items.reduce((s, f) => s + f.file.size, 0);
  const done = items.filter((f) => f.state === "done").length;
  const pending = items.filter((f) => f.state === "queued" || f.state === "error").length;

  if (!events.length) {
    return (
      <Panel eyebrow="Live QR Gallery" title="Raw Content Uploader">
        <p className="adm-empty">Create an event first — photos are uploaded into an event&rsquo;s private gallery.</p>
      </Panel>
    );
  }

  return (
    <Panel
      eyebrow="Live QR Gallery"
      title="Raw Content Uploader"
      actions={
        <label className="adm-select">
          <span className="sr-only">Upload to event</span>
          <select value={eventId} onChange={(e) => onEventChange(e.target.value)} disabled={running}>
            {targets.map((e) => (
              <option key={e.id} value={e.id}>
                {e.clientName} · {e.eventType} {e.photoCount ? `(${e.photoCount})` : ""}
              </option>
            ))}
          </select>
        </label>
      }
    >
      <div
        className={`drop ${drag ? "is-drag" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          add(e.dataTransfer.files);
        }}
      >
        <span className="drop__icon">
          <IconUpload />
        </span>
        <p className="drop__title">Drag &amp; drop raw photos here</p>
        <p className="drop__hint">JPG, PNG, HEIC and camera RAW (CR3, NEF, ARW, DNG) · up to 200 MB each · uploads straight to secure cloud storage</p>
        <button type="button" className="btn btn--outline btn--sm" onClick={() => inputRef.current?.click()}>
          Browse files
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {target && <LiveUploadCard event={target} />}

      {target && (
        <div className="adm-toggles">
          <Toggle
            checked={target.autoWatermark}
            onChange={(v) => void setFlag("autoWatermark", v)}
            icon={<IconDroplet />}
            label="Auto-Watermark"
            hint="Marks this event's client previews with your studio name"
          />
          <Toggle
            checked={target.lockDownloads}
            onChange={(v) => void setFlag("lockDownloads", v)}
            icon={<IconLock />}
            label="Lock High-Res Downloads Until Full Payment"
            hint={
              target.paymentStatus === "PAID"
                ? "Paid in full — downloads are open"
                : due > 0
                  ? `${pkr(due)} still due — client can view & heart, not download`
                  : "No bill recorded — downloads stay locked until marked paid"
            }
          />
        </div>
      )}

      {items.length > 0 && (
        <>
          <div className="up-summary">
            <span>
              <b>{done}</b> / {items.length} uploaded · {formatBytes(total)}
            </span>
            {target?.lockDownloads && target.paymentStatus !== "PAID" && (
              <Badge tone="amber">
                <IconLock /> Downloads locked
              </Badge>
            )}
            {done > 0 && !running && (
              <button
                className="adm-link"
                onClick={clearDone}
                title="Removes them from this list only — the photos stay in the gallery. To delete a photo, use 🗑 in Event Gallery below."
              >
                Clear this list
              </button>
            )}
            {(running || pending > 0) && (
              <button className="btn btn--gold btn--sm up-start" onClick={() => void start()} disabled={running}>
                {running ? <span className="spinner" aria-hidden /> : <IconUpload />}
                {running ? "Uploading…" : `Upload ${pending} to ${target?.clientName ?? "event"}`}
              </button>
            )}
          </div>
          <ul className="up-grid">
            {items.map((f, i) => (
              <li key={f.id} className={`up-item ${f.state === "done" ? "is-done" : ""} ${f.state === "error" ? "is-error" : ""}`}>
                <div className="up-thumb">
                  {f.url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                    <img src={f.url} alt="" />
                  ) : (
                    <span className="up-raw">
                      <IconImage />
                      {f.ext}
                    </span>
                  )}
                  {target?.autoWatermark && <span className="up-wm">{studioName}</span>}
                  {target?.lockDownloads && target.paymentStatus !== "PAID" && (
                    <span className="up-lock" title="High-res download locked">
                      <IconLock />
                    </span>
                  )}
                  {f.state !== "uploading" && (
                    <button
                      className="up-remove"
                      onClick={() =>
                        setItems((cur) => {
                          if (cur[i].url) URL.revokeObjectURL(cur[i].url!);
                          return cur.filter((_, j) => j !== i);
                        })
                      }
                      aria-label={`Remove ${f.file.name}`}
                    >
                      <IconTrash />
                    </button>
                  )}
                </div>
                <p className="up-name" title={f.file.name}>
                  {f.file.name}
                </p>
                <div className="up-bar">
                  <span style={{ width: `${f.state === "done" ? 100 : f.progress}%` }} />
                </div>
                <p className="up-meta" title={f.error}>
                  {f.state === "done"
                    ? "Live in gallery"
                    : f.state === "error"
                      ? `Failed — ${f.error ?? "retry"}`
                      : f.state === "uploading"
                        ? `${Math.round(f.progress)}% · ${formatBytes(f.file.size)}`
                        : `Ready · ${formatBytes(f.file.size)}`}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="adm-note">Photos upload straight from your browser to private cloud storage. Clients see them only with the event PIN. To delete a photo from the gallery, use 🗑 in <b>Event Gallery</b> below — open galleries update within seconds.</p>
    </Panel>
  );
}

/* ======================= Client selection (hearted photos) ======================= */
export function FavoritesTracker({ favorites, events, compact = false }: { favorites: DashFavorite[]; events: DashEvent[]; compact?: boolean }) {
  const now = useNow();
  const [eventId, setEventId] = useState("all");
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const list = favorites.filter((f) => (eventId === "all" || f.eventId === eventId) && byId.has(f.eventId));
  const shown = compact ? list.slice(0, 5) : list;
  const eventIds = [...new Set(favorites.map((f) => f.eventId))].filter((id) => byId.has(id));

  const exportList = () => {
    const lines = list.map((f) => `${byId.get(f.eventId)!.clientName} — ${f.fileName}`);
    copyText(lines.join("\n"), `${lines.length} selections copied`);
  };

  return (
    <Panel
      eyebrow="Album Selection"
      title={
        <>
          Client Favourites{" "}
          <Badge tone="green" pulse>
            Live
          </Badge>
        </>
      }
      actions={
        !compact && (
          <>
            <label className="adm-select">
              <span className="sr-only">Filter by event</span>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)}>
                <option value="all">All events</option>
                {eventIds.map((id) => (
                  <option key={id} value={id}>
                    {byId.get(id)!.clientName} · {byId.get(id)!.eventType}
                  </option>
                ))}
              </select>
            </label>
            <button className="adm-icon-btn" onClick={exportList} disabled={!list.length} aria-label="Copy selection list" title="Copy list for the album designer">
              <IconCopy />
            </button>
          </>
        )
      }
    >
      <ul className="fav-list">
        {shown.map((f) => {
          const ev = byId.get(f.eventId)!;
          return (
            <li key={f.photoId} className="fav">
              <span className="fav__thumb">
                {f.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed R2 URL
                  <img src={f.thumbUrl} alt="" width={56} height={56} loading="lazy" />
                ) : (
                  <span className="fav__ph">
                    <IconImage />
                  </span>
                )}
                <i>
                  <IconHeart />
                </i>
              </span>
              <span className="fav__body">
                <b>{ev.clientName}</b>
                <small>
                  hearted {f.fileName} · {ev.eventType}
                </small>
              </span>
              <span className="fav__time">{now ? timeAgo(f.favoritedAt, now) : ""}</span>
            </li>
          );
        })}
        {shown.length === 0 && <li className="adm-empty">No favourites yet. They appear here the moment a client taps ❤ in their gallery.</li>}
      </ul>
      {!compact && <p className="adm-note">Updates every 30 seconds while this page is open.</p>}
    </Panel>
  );
}
