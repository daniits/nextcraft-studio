"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/admin-client";
import { formatBytes, formatPin } from "@/lib/admin-data";
import type { DashEvent } from "@/lib/dashboard-types";
import { IconCopy, IconDownload, IconExternal, IconHeart, IconImage, IconTrash } from "../Icons";
import { copyText } from "./Events";
import { Panel, notify } from "./ui";

type Photo = {
  id: string;
  fileName: string;
  isFavorited: boolean;
  fileSizeBytes: number;
  thumbUrl: string | null;
  downloadUrl: string | null;
};
type Page = { total: number; favorites: number; nextCursor: string | null; photos: Photo[] };

/** Admin view of one event's uploaded photos — pick the event, see the client's hearts, remove photos. */
export function EventGallery({
  events,
  eventId,
  onEventChange,
  refreshKey,
  reload,
}: {
  events: DashEvent[];
  eventId: string;
  onEventChange: (id: string) => void;
  refreshKey: number;
  reload: () => Promise<void>;
}) {
  const [filter, setFilter] = useState<"all" | "favs">("all");
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const event = events.find((e) => e.id === eventId) ?? null;

  const load = useCallback(
    async (cursor?: string) => {
      if (!eventId) return;
      setLoading(true);
      setError("");
      // New event or filter: drop the previous event's photos right away
      if (!cursor) setData(null);
      try {
        const qs = new URLSearchParams({ eventId, ...(filter === "favs" ? { favorites: "1" } : {}), ...(cursor ? { cursor } : {}) });
        const page = await api<Page>(`/api/events/photos?${qs}`);
        setData((prev) => (cursor && prev ? { ...page, photos: [...prev.photos, ...page.photos] } : page));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [eventId, filter],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- (re)load when the event, filter or uploads change
    void load();
  }, [load, refreshKey]);

  const remove = async (p: Photo) => {
    if (!window.confirm(`Delete ${p.fileName}? The client won't see it any more.`)) return;
    try {
      await api(`/api/photos?id=${p.id}`, { method: "DELETE" });
      setData((d) => d && { ...d, total: d.total - 1, favorites: d.favorites - (p.isFavorited ? 1 : 0), photos: d.photos.filter((x) => x.id !== p.id) });
      notify(`${p.fileName} deleted · ${formatBytes(p.fileSizeBytes)} freed`);
      void reload();
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const copyFavourites = async () => {
    if (!eventId) return;
    try {
      const all: string[] = [];
      let cursor: string | null = null;
      do {
        const qs = new URLSearchParams({ eventId, favorites: "1", ...(cursor ? { cursor } : {}) });
        const page: Page = await api<Page>(`/api/events/photos?${qs}`);
        all.push(...page.photos.map((p) => p.fileName));
        cursor = page.nextCursor;
      } while (cursor);
      if (!all.length) return notify("No favourites selected yet");
      copyText(`${event?.clientName} — ${event?.eventType} (album selection)\n` + all.join("\n"), `${all.length} favourites copied`);
    } catch (e) {
      notify((e as Error).message);
    }
  };

  if (!events.length) return null;

  return (
    <Panel
      eyebrow="Event Gallery"
      title="Photos by Event"
      className="eg"
      actions={
        <label className="adm-select">
          <span className="sr-only">Choose event</span>
          <select value={eventId} onChange={(e) => onEventChange(e.target.value)}>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.clientName} · {e.eventType} ({e.photoCount})
              </option>
            ))}
          </select>
        </label>
      }
    >
      <div className="adm-toolbar">
        <div className="adm-chips" role="tablist" aria-label="Filter photos">
          <button role="tab" aria-selected={filter === "all"} className={filter === "all" ? "is-active" : ""} onClick={() => setFilter("all")}>
            All Photos <span>{data?.total ?? event?.photoCount ?? 0}</span>
          </button>
          <button role="tab" aria-selected={filter === "favs"} className={filter === "favs" ? "is-active" : ""} onClick={() => setFilter("favs")}>
            Client Favourites <span>{data?.favorites ?? event?.favoriteCount ?? 0}</span>
          </button>
        </div>
        <div className="eg__actions">
          {event && (
            <>
              <span className="adm-dim">PIN {formatPin(event.pinCode)}</span>
              <button className="adm-icon-btn" onClick={() => void copyFavourites()} aria-label="Copy favourites list" title="Copy favourites list for the album">
                <IconCopy />
              </button>
              <a className="adm-icon-btn" href={`/?pin=${event.pinCode}`} target="_blank" rel="noopener noreferrer" aria-label="Open the client's gallery" title="Open client view">
                <IconExternal />
              </a>
            </>
          )}
        </div>
      </div>

      {error && <p className="field__error">{error}</p>}
      {!data && loading && <p className="adm-empty">Loading photos…</p>}
      {data && data.photos.length === 0 && (
        <p className="adm-empty">
          {filter === "favs" ? "The client hasn't hearted any photos yet." : "No photos in this event yet — upload them with the uploader above."}
        </p>
      )}

      {data && data.photos.length > 0 && (
        <div className="eg__grid">
          {data.photos.map((p) => (
            <figure key={p.id} className={`portal__item ${p.isFavorited ? "is-fav" : ""}`}>
              {p.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed R2 URL
                <img className="portal__img" src={p.thumbUrl} alt={p.fileName} loading="lazy" decoding="async" />
              ) : (
                <span className="portal__ph">
                  <IconImage />
                </span>
              )}
              <figcaption title={`${p.fileName} · ${formatBytes(p.fileSizeBytes)}`}>{p.fileName}</figcaption>
              {p.isFavorited && (
                <span className="eg__heart" title="Client favourite">
                  <IconHeart />
                </span>
              )}
              <button type="button" className="eg__del" onClick={() => void remove(p)} aria-label={`Delete ${p.fileName}`} title="Delete photo">
                <IconTrash />
              </button>
              {p.downloadUrl && (
                <a className="portal__dl" href={p.downloadUrl} aria-label={`Download ${p.fileName}`} title="Download original">
                  <IconDownload />
                </a>
              )}
            </figure>
          ))}
        </div>
      )}

      {data?.nextCursor && (
        <div className="portal__more eg__more">
          <button className="btn btn--outline btn--sm" onClick={() => void load(data.nextCursor!)} disabled={loading}>
            {loading ? "Loading…" : `Load more (${data.photos.length} of ${filter === "favs" ? data.favorites : data.total})`}
          </button>
        </div>
      )}
    </Panel>
  );
}
