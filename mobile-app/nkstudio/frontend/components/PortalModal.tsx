"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import Dialog from "./Dialog";
import { IconHeart, IconWhatsApp, IconDownload, IconLock, IconImage } from "./Icons";
import { GALLERY, SITE, whatsappLink } from "@/lib/config";
import { toggleFav, useStoredFavs, type GalleryEvent } from "@/lib/demo-store";
import { GalleryError, gallerySync, setFavorite, verifyPin, type LiveGallery, type LivePhoto } from "@/lib/gallery-client";
import PhotoViewer from "./PhotoViewer";
import { openExternal } from "@/lib/native";

type Props = { open: boolean; event: GalleryEvent; onClose: () => void };

export default function PortalModal({ open, event, onClose }: Props) {
  return (
    <Dialog open={open} onClose={onClose} labelledBy="portal-title" className="portal-dialog">
      {event.live ? <LivePortal key={event.pin} pin={event.pin} initial={event.live} /> : <DemoPortal event={event} />}
    </Dialog>
  );
}

/* ======================= Real event gallery (database + R2) ======================= */
function LivePortal({ pin, initial }: { pin: string; initial: LiveGallery }) {
  const [photos, setPhotos] = useState<LivePhoto[]>(initial.photos);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState<"all" | "favs">("all");
  const [notice, setNotice] = useState("");
  const [total, setTotal] = useState(initial.photoCount);
  const [fresh, setFresh] = useState(0);
  /** Photo open in the full-screen viewer */
  const [viewId, setViewId] = useState<string | null>(null);
  const g = initial;

  // Latest values for the live-sync timer (it runs outside React's render cycle)
  const photosRef = useRef(photos);
  const cursorRef = useRef(cursor);
  useEffect(() => {
    photosRef.current = photos;
    cursorRef.current = cursor;
  }, [photos, cursor]);

  /*
   * Live gallery: every 8 s a tiny check ("how many photos, which is newest?"). Only when that changes
   * does it fetch the id list — new photos are appended, photos the studio deleted disappear.
   */
  useEffect(() => {
    let stopped = false;
    let busy = false;
    let version: string | null = null;
    const tick = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const check = await gallerySync(pin);
        if (stopped) return;
        setTotal(check.photoCount);
        if (check.version === version) return;

        const full = await gallerySync(pin, true);
        if (stopped || !full.ids) return;
        const onServer = new Set(full.ids);
        const kept = photosRef.current.filter((p) => onServer.has(p.id));

        // New photos come after the last one we have — fetch them (only once every page is loaded)
        let added: LivePhoto[] = [];
        if (!cursorRef.current) {
          const have = new Set(kept.map((p) => p.id));
          const missing = new Set(full.ids.filter((id) => !have.has(id)));
          if (missing.size) {
            const res = await verifyPin(pin, kept.at(-1)?.id);
            if (stopped) return;
            added = res.photos.filter((p) => missing.has(p.id));
            if (res.nextCursor) setCursor(res.nextCursor);
          }
        }

        setPhotos((current) => {
          const base = current.filter((p) => onServer.has(p.id));
          const ids = new Set(base.map((p) => p.id));
          const next = [...base, ...added.filter((p) => !ids.has(p.id))];
          return next.length === current.length && added.length === 0 ? current : next;
        });
        if (added.length) setFresh((n) => n + added.length);
        setTotal(full.photoCount);
        version = full.version;
      } catch {
        /* offline or busy — try again next tick */
      } finally {
        busy = false;
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 8000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [pin]);

  useEffect(() => {
    if (!fresh) return;
    const t = window.setTimeout(() => setFresh(0), 8000);
    return () => window.clearTimeout(t);
  }, [fresh]);

  const favs = photos.filter((p) => p.isFavorited);
  const items = filter === "all" ? photos : favs;

  // Full-screen viewer: if the open photo disappears (deleted live, or un-hearted in Favourites) show its neighbour
  const viewIndex = viewId ? items.findIndex((p) => p.id === viewId) : -1;
  const lastViewIndex = useRef(0);
  useEffect(() => {
    if (viewIndex >= 0) lastViewIndex.current = viewIndex;
    else if (viewId) setViewId(items[Math.min(lastViewIndex.current, items.length - 1)]?.id ?? null);
  }, [viewIndex, viewId, items]);
  const studioPhone = g.studio.whatsappNumber || SITE.whatsappNumber;

  const toggle = async (p: LivePhoto) => {
    const next = !p.isFavorited;
    setPhotos((list) => list.map((x) => (x.id === p.id ? { ...x, isFavorited: next } : x)));
    try {
      await setFavorite(pin, p.id, next);
    } catch (err) {
      setPhotos((list) => list.map((x) => (x.id === p.id ? { ...x, isFavorited: !next } : x)));
      setNotice((err as GalleryError).message);
    }
  };

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const more = await verifyPin(pin, cursor);
      setPhotos((list) => [...list, ...more.photos.filter((p) => !list.some((x) => x.id === p.id))]);
      setCursor(more.nextCursor);
    } catch (err) {
      setNotice((err as GalleryError).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const downloadAll = async () => {
    const list = photos.filter((p) => p.downloadUrl);
    for (const p of list) {
      const a = document.createElement("a");
      a.href = p.downloadUrl!;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      await new Promise((r) => setTimeout(r, 600));
    }
  };

  const message =
    `Assalam o Alaikum ${g.studio.name}! These are our favourite pictures for the album (${g.event.clientName} — ${g.event.eventType}, PIN ${pin}):\n` +
    favs.map((p) => `• ${p.fileName}`).join("\n");

  return (
    <div className="portal">
      <header className="portal__head">
        <div>
          <span className="eyebrow">Private Client Gallery · {g.studio.name}</span>
          <h2 id="portal-title" className="portal__title">
            {g.event.clientName} — {g.event.eventType}
          </h2>
          <p className="portal__meta">
            {g.event.venue} · {total.toLocaleString("en-US")} photo{total === 1 ? "" : "s"}
          </p>
        </div>
        <div className="portal__tabs" role="tablist" aria-label="Filter photos">
          <button role="tab" aria-selected={filter === "all"} className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>
            All Photos
          </button>
          <button role="tab" aria-selected={filter === "favs"} className={filter === "favs" ? "is-active" : ""} onClick={() => setFilter("favs")}>
            <IconHeart /> Favourites <span className="count">{favs.length}</span>
          </button>
        </div>
      </header>

      {g.downloadsLocked && photos.length > 0 && (
        <p className="portal__notice">
          <IconLock /> You can view and heart photos now. High-resolution downloads unlock once your booking is fully paid.
        </p>
      )}
      {fresh > 0 && (
        <p className="portal__notice" role="status">
          <IconImage /> {fresh} new photo{fresh === 1 ? "" : "s"} just added — scroll down to see {fresh === 1 ? "it" : "them"}
        </p>
      )}
      {notice && (
        <p className="portal__notice portal__notice--error" role="alert">
          {notice}
        </p>
      )}

      {viewId && viewIndex >= 0 && (
        <PhotoViewer
          photos={items}
          index={viewIndex}
          watermark={g.event.autoWatermark ? g.studio.name : null}
          onIndex={(i) => setViewId(items[i]?.id ?? null)}
          onClose={() => setViewId(null)}
          onToggleFav={(p) => void toggle(p)}
        />
      )}

      <div className="portal__grid">
        {photos.length === 0 && <p className="portal__empty">Your photos are being uploaded by the studio — please check back soon.</p>}
        {photos.length > 0 && items.length === 0 && <p className="portal__empty">Tap the heart on any photo to add it to your album selection.</p>}
        {items.map((p) => (
          <figure key={p.id} className={`portal__item ${p.isFavorited ? "is-fav" : ""}`}>
            {p.viewUrl ? (
              <button type="button" className="portal__open" onClick={() => setViewId(p.id)} aria-label={`View ${p.fileName} full screen`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed R2 URL */}
                <img className="portal__img" src={p.viewUrl} alt={p.fileName} loading="lazy" decoding="async" />
              </button>
            ) : (
              <span className="portal__ph">
                <IconImage />
              </span>
            )}
            {g.event.autoWatermark && <span className="portal__wm">{g.studio.name}</span>}
            <figcaption>{p.fileName}</figcaption>
            {p.downloadUrl && (
              <a className="portal__dl" href={p.downloadUrl} aria-label={`Download ${p.fileName}`} title="Download full resolution">
                <IconDownload />
              </a>
            )}
            <button
              type="button"
              className="portal__heart"
              aria-pressed={p.isFavorited}
              aria-label={p.isFavorited ? `Remove ${p.fileName} from favourites` : `Add ${p.fileName} to favourites`}
              onClick={() => void toggle(p)}
            >
              <IconHeart />
            </button>
          </figure>
        ))}
      </div>

      {cursor && filter === "all" && (
        <div className="portal__more">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => void loadMore()} disabled={loadingMore}>
            {loadingMore ? "Loading…" : `Load more photos (${photos.length} of ${total})`}
          </button>
        </div>
      )}

      <footer className="portal__foot">
        <p>
          <strong className="gold-text">{favs.length}</strong> selected for your album
        </p>
        <div className="portal__actions">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={g.downloadsLocked || !photos.some((p) => p.downloadUrl)}
            title={g.downloadsLocked ? "Unlocks after full payment" : undefined}
            onClick={() => void downloadAll()}
          >
            {g.downloadsLocked ? <IconLock /> : <IconDownload />} Download All
          </button>
          <button
            type="button"
            className={`btn btn--gold ${favs.length === 0 ? "is-disabled" : ""}`}
            disabled={favs.length === 0}
            onClick={() => openExternal(`https://wa.me/${studioPhone}?text=${encodeURIComponent(message)}`)}
          >
            <IconWhatsApp /> Send Selection
          </button>
        </div>
      </footer>
    </div>
  );
}

/* ======================= Website demo gallery (PIN 123456) ======================= */
function DemoPortal({ event }: { event: GalleryEvent }) {
  // Demo hearts are kept in this browser only
  const stored = useStoredFavs();
  const favs = useMemo(() => new Set(stored.filter((f) => f.pin === event.pin).map((f) => f.index)), [stored, event.pin]);
  const [filter, setFilter] = useState<"all" | "favs">("all");

  const items = GALLERY.map((g, i) => ({ ...g, i })).filter((g) => filter === "all" || favs.has(g.i));

  const message =
    `Assalam o Alaikum NK Studio! These are our favourite pictures for the album (Event: ${event.title}):\n` +
    [...favs]
      .sort((a, b) => a - b)
      .map((i) => `• NK-${String(i + 1).padStart(4, "0")} – ${GALLERY[i].title}`)
      .join("\n");

  return (
    <div className="portal">
      <header className="portal__head">
        <div>
          <span className="eyebrow">Private Client Gallery · Demo</span>
          <h2 id="portal-title" className="portal__title">
            {event.title}
          </h2>
          <p className="portal__meta">
            {event.place} · {GALLERY.length} edited frames · Raw set uploading live
          </p>
        </div>
        <div className="portal__tabs" role="tablist" aria-label="Filter photos">
          <button role="tab" aria-selected={filter === "all"} className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>
            All Photos
          </button>
          <button role="tab" aria-selected={filter === "favs"} className={filter === "favs" ? "is-active" : ""} onClick={() => setFilter("favs")}>
            <IconHeart /> Favourites <span className="count">{favs.size}</span>
          </button>
        </div>
      </header>

      <div className="portal__grid">
        {items.length === 0 && <p className="portal__empty">Tap the heart on any photo to add it to your album selection.</p>}
        {items.map((g) => {
          const on = favs.has(g.i);
          return (
            <figure key={g.src} className={`portal__item ${on ? "is-fav" : ""}`}>
              <Image src={g.src} alt={g.title} fill sizes="(max-width: 640px) 50vw, 240px" />
              <figcaption>NK-{String(g.i + 1).padStart(4, "0")}</figcaption>
              <button
                type="button"
                className="portal__heart"
                aria-pressed={on}
                aria-label={on ? `Remove ${g.title} from favourites` : `Add ${g.title} to favourites`}
                onClick={() => toggleFav(event.pin, g.i)}
              >
                <IconHeart />
              </button>
            </figure>
          );
        })}
      </div>

      <footer className="portal__foot">
        <p>
          <strong className="gold-text">{favs.size}</strong> selected for your album
        </p>
        <div className="portal__actions">
          <button type="button" className="btn btn--ghost" disabled title="Available in your real event gallery">
            <IconDownload /> Download All
          </button>
          <a
            className={`btn btn--gold ${favs.size === 0 ? "is-disabled" : ""}`}
            aria-disabled={favs.size === 0}
            href={favs.size ? whatsappLink(message) : undefined}
            target="_blank"
            rel="noopener noreferrer"
          >
            <IconWhatsApp /> Send Selection
          </a>
        </div>
      </footer>
    </div>
  );
}
